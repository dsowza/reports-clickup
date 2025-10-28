import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type { ClickUpTeam, ClickUpUser, ClickUpSpace, ClickUpFolder, ClickUpList, ClickUpTask, ChartData, ClickUpCustomTaskType } from './types';
import * as clickupService from './services/clickupService';
import { generateSummary } from './services/geminiService';
import HelpModal from './components/HelpModal';
import Loader from './components/Loader';
import SelectInput from './components/SelectInput';
import ChartRenderer from './components/ChartRenderer';

declare global {
    interface Window {
        marked: {
            parse: (markdown: string) => string;
        };
        htmlDocx: {
            asBlob: (html: string) => Blob;
        };
        saveAs: (blob: Blob, filename: string) => void;
        Chart: any;
    }
}

type SummaryContent = { type: 'text'; content: string } | { type: 'chart'; content: ChartData };

const promptProfiles = {
    'gerencial': {
        label: 'Padrão (Gerencial)',
        instructions: 'Seu objetivo é fornecer um resumo gerencial que vá além da simples listagem de tarefas, focando criticamente na eficiência, precisão do planejamento e identificação de gargalos.'
    },
    'team-lead': {
        label: 'Team Lead',
        instructions: 'Seu objetivo é analisar a dinâmica e a saúde da equipe. Foque na distribuição de trabalho, colaboração (analisando comentários), identificação de membros sobrecarregados e os principais bloqueios que impactaram o time. Aponte oportunidades de melhoria nos processos internos.'
    },
    'tech-lead': {
        label: 'Tech Lead',
        instructions: 'Seu objetivo é uma análise técnica da sprint. Avalie a complexidade das tarefas, identifique possíveis débitos técnicos mencionados nos comentários, e analise a natureza dos bugs (se foram reportados por clientes ou correções internas/fixes). Destaque as soluções técnicas mais desafiadoras.'
    },
    'delivery-lead': {
        label: 'Líder de Delivery (Gestor de Resultados)',
        instructions: 'Seu objetivo é focar nos resultados de negócio e KPIs. Avalie a performance da sprint em relação às metas. Destaque a taxa de entrega no prazo, a precisão das estimativas (custo) e o valor entregue ao cliente. O resumo deve ser conciso e orientado a dados de alto nível.'
    },
    'developer': {
        label: 'Desenvolvedor',
        instructions: 'Seu objetivo é criar um resumo focado no desempenho individual. Analise as entregas da pessoa selecionada, compare suas estimativas com o tempo real, identifique seus principais desafios e aprendizados. Se nenhuma pessoa for selecionada, faça uma análise geral da perspectiva de um dev, focando no trabalho técnico realizado pela equipe.'
    }
};

const formatMilliseconds = (ms: number | undefined | null): string => {
    if (ms === undefined || ms === null || ms === 0) {
        return 'N/A';
    }
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);

    let result = '';
    if (hours > 0) {
        result += `${hours}h `;
    }
    if (minutes > 0 || hours === 0) {
        result += `${minutes}m`;
    }
    return result.trim() || '0m';
};

const formatDate = (timestamp: string | null): string => {
    if (!timestamp) return 'N/A';
    // Timestamps from ClickUp are strings of numbers (milliseconds)
    return new Date(parseInt(timestamp, 10)).toLocaleDateString('pt-BR');
};

const parseSummaryContent = (rawText: string): SummaryContent[] => {
    if (!rawText) return [];
    const pattern = /```gemini-chart\s*([\s\S]*?)\s*```/g;
    const parts: SummaryContent[] = [];
    let lastIndex = 0;
    let match;

    while ((match = pattern.exec(rawText)) !== null) {
        // Add text before the chart block
        if (match.index > lastIndex) {
            parts.push({ type: 'text', content: rawText.substring(lastIndex, match.index) });
        }

        // Add the chart block
        try {
            const chartJson = JSON.parse(match[1]);
            parts.push({ type: 'chart', content: chartJson as ChartData });
        } catch (e) {
            console.error("Failed to parse chart JSON:", e);
            parts.push({ type: 'text', content: `[Erro ao renderizar gráfico: JSON inválido]` });
        }

        lastIndex = pattern.lastIndex;
    }

    // Add any remaining text after the last chart block
    if (lastIndex < rawText.length) {
        parts.push({ type: 'text', content: rawText.substring(lastIndex) });
    }

    return parts;
};


const App: React.FC = () => {
    // State
    const [clickupApiKey, setClickupApiKey] = useState('');
    const [activeClickupApiKey, setActiveClickupApiKey] = useState(''); // Key that triggers data loading
    // REVERT: Re-added Gemini API key state to allow user input.
    const [geminiApiKey, setGeminiApiKey] = useState('');
    const [activeGeminiApiKey, setActiveGeminiApiKey] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [loaderMessage, setLoaderMessage] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);

    // Data State
    const [teams, setTeams] = useState<ClickUpTeam[]>([]);
    const [users, setUsers] = useState<ClickUpUser[]>([]);
    const [spaces, setSpaces] = useState<ClickUpSpace[]>([]);
    const [folders, setFolders] = useState<ClickUpFolder[]>([]);
    const [lists, setLists] = useState<ClickUpList[]>([]);
    const [customTaskTypes, setCustomTaskTypes] = useState<ClickUpCustomTaskType[]>([]);
    
    // Selection State
    const [selectedTeam, setSelectedTeam] = useState('');
    const [selectedUser, setSelectedUser] = useState('');
    const [selectedSpace, setSelectedSpace] = useState('');
    const [selectedFolder, setSelectedFolder] = useState('');
    const [selectedList, setSelectedList] = useState('');

    // Summary State
    const [summaryInstructions, setSummaryInstructions] = useState('');
    const [summary, setSummary] = useState('');
    const [selectedCharts, setSelectedCharts] = useState<string[]>([]);
    const [customChartRequest, setCustomChartRequest] = useState('');
    const [selectedProfile, setSelectedProfile] = useState('gerencial');


    const parsedSummary = useMemo(() => parseSummaryContent(summary), [summary]);
    const isDataLoaded = teams.length > 0;

    const chartOptions = useMemo(() => [
        { id: 'status_distribution', label: 'Distribuição de Tarefas por Status' },
        { id: 'assignee_performance', label: 'Desempenho por Responsável' },
        { id: 'estimated_vs_spent', label: 'Comparativo de Tempo Estimado vs. Realizado' },
        { id: 'burndown', label: 'Gráfico de Burndown da Sprint' },
        { id: 'burnup', label: 'Gráfico de Burnup da Sprint' },
    ], []);
    
    const mappedProfiles = useMemo(() => Object.entries(promptProfiles).map(([key, value]) => ({
        value: key,
        label: value.label
    })), []);

    // Load API keys from localStorage on initial render
    useEffect(() => {
        const savedClickupKey = localStorage.getItem('clickupApiKey');
        if (savedClickupKey) {
            setClickupApiKey(savedClickupKey);
            setActiveClickupApiKey(savedClickupKey);
        }
        // REVERT: Re-added logic for loading Gemini API key from localStorage.
        const savedGeminiKey = localStorage.getItem('geminiApiKey');
        if (savedGeminiKey) {
            setGeminiApiKey(savedGeminiKey);
            setActiveGeminiApiKey(savedGeminiKey);
        }
    }, []);

    const handleLoadInitialData = useCallback(async () => {
        if (!activeClickupApiKey) return;
        
        setError(null);
        setIsLoading(true);
        setLoaderMessage("Carregando dados do ClickUp...");
        setTeams([]);
        // Reset all selections and data
        setSelectedTeam('');
        setUsers([]);
        setSelectedSpace('');
        setSpaces([]);
        setSelectedFolder('');
        setFolders([]);
        setSelectedList('');
        setLists([]);
        setCustomTaskTypes([]);
        setSummary('');

        try {
            const fetchedTeams = await clickupService.getTeams(activeClickupApiKey);
            setTeams(fetchedTeams);
        } catch (e) {
            if (e instanceof Error) setError(e.message);
            else setError("An unknown error occurred.");
        } finally {
            setIsLoading(false);
        }
    }, [activeClickupApiKey]);

    // Effect to fetch teams when the active API key is set
    useEffect(() => {
        handleLoadInitialData();
    }, [handleLoadInitialData]);

    // Effect to fetch spaces and users when a team is selected
    useEffect(() => {
        if (!selectedTeam || !activeClickupApiKey) return;
        
        const fetchTeamData = async () => {
            setIsLoading(true);
            setLoaderMessage("Carregando espaços, usuários e tipos de tarefa...");
            setError(null);
            try {
                const [fetchedSpaces, fetchedCustomTypes] = await Promise.all([
                    clickupService.getSpaces(activeClickupApiKey, selectedTeam),
                    clickupService.getCustomTaskTypes(activeClickupApiKey, selectedTeam),
                ]);

                setSpaces(fetchedSpaces);
                setCustomTaskTypes(fetchedCustomTypes);

                const teamData = teams.find(t => t.id === selectedTeam);
                if (teamData) {
                    const members = teamData.members
                        .map(m => m.user)
                        .filter(u => u.username)
                        .sort((a, b) => a.username.localeCompare(b.username));
                    setUsers(members);
                }
            } catch (e) {
                if (e instanceof Error) setError(e.message);
            } finally {
                setIsLoading(false);
            }
        };

        fetchTeamData();
    }, [selectedTeam, activeClickupApiKey, teams]);
    
    // Effect to fetch folders when a space is selected
    useEffect(() => {
        if (!selectedSpace || !activeClickupApiKey) return;

        const fetchFolders = async () => {
            setIsLoading(true);
            setLoaderMessage("Carregando diretórios...");
            setError(null);
            try {
                const fetchedFolders = await clickupService.getFolders(activeClickupApiKey, selectedSpace);
                setFolders(fetchedFolders);
            } catch(e) {
                if (e instanceof Error) setError(e.message);
            } finally {
                setIsLoading(false);
            }
        };
        fetchFolders();
    }, [selectedSpace, activeClickupApiKey]);

    // Effect to fetch lists when a folder is selected
    useEffect(() => {
        if (!selectedFolder || !activeClickupApiKey) return;
        
        const fetchLists = async () => {
            setIsLoading(true);
            setLoaderMessage("Carregando listas/sprints...");
            setError(null);
            try {
                const fetchedLists = await clickupService.getLists(activeClickupApiKey, selectedFolder);
                setLists(fetchedLists);
            } catch(e) {
                if (e instanceof Error) setError(e.message);
            } finally {
                setIsLoading(false);
            }
        };
        fetchLists();
    }, [selectedFolder, activeClickupApiKey]);

    // Event Handlers
    const handleApiKeySave = () => {
        localStorage.setItem('clickupApiKey', clickupApiKey);
        // REVERT: Re-added saving Gemini API key to localStorage.
        localStorage.setItem('geminiApiKey', geminiApiKey);
        if (clickupApiKey) {
            setActiveClickupApiKey(clickupApiKey); // This will trigger the data loading effect
        }
        if (geminiApiKey) {
            setActiveGeminiApiKey(geminiApiKey);
        }
    };
    
    const handleChartSelectionChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const { id, checked } = e.target;
        setSelectedCharts(prev =>
            checked ? [...prev, id] : prev.filter(chartId => chartId !== id)
        );
    }, []);

    const handleGenerateSummary = async () => {
        // REVERT: Re-added check for Gemini API key.
        if (!selectedList || !activeGeminiApiKey) {
            setError("Por favor, selecione uma sprint/lista e insira sua chave da API Gemini.");
            return;
        }

        setIsGenerating(true);
        setError(null);
        setSummary('');

        try {
            setLoaderMessage("Buscando tarefas da sprint...");
            let tasks = await clickupService.getTasksForList(activeClickupApiKey, selectedList);

            if (selectedUser) {
                tasks = tasks.filter(task => 
                    task.assignees.some(assignee => assignee.id === parseInt(selectedUser, 10))
                );
            }

            if (tasks.length === 0) {
                setSummary('<p class="text-gray-600">Nenhuma tarefa encontrada para os filtros selecionados.</p>');
                setIsGenerating(false);
                return;
            }

            setLoaderMessage(`Buscando comentários para ${tasks.length} tarefas...`);
            const tasksWithComments = await Promise.all(
                tasks.map(async (task) => {
                    try {
                        const comments = await clickupService.getTaskComments(activeClickupApiKey, task.id);
                        return { ...task, comments: comments || [] };
                    } catch (error) {
                        console.warn(`Não foi possível buscar comentários para a tarefa ${task.id}:`, error);
                        return { ...task, comments: [] };
                    }
                })
            );


            setLoaderMessage("Analisando dados e gerando resumo com a IA...");
            const totalTimeEstimate = tasksWithComments.reduce((acc, task) => acc + (task.time_estimate || 0), 0);
            const totalTimeSpent = tasksWithComments.reduce((acc, task) => acc + (task.time_spent || 0), 0);

            const tasksWithDueDate = tasksWithComments.filter(task => task.due_date);
            const tasksDeliveredOnTime = tasksWithDueDate.filter(task => {
                const completionTimestamp = Math.max(
                    parseInt(task.date_closed || '0', 10),
                    parseInt(task.date_done || '0', 10)
                );
                if (completionTimestamp === 0 || !task.due_date) return false;
                return completionTimestamp <= parseInt(task.due_date, 10);
            }).length;

            const deliveryOnTimeRate = tasksWithDueDate.length > 0
                ? ((tasksDeliveredOnTime / tasksWithDueDate.length) * 100).toFixed(1)
                : 'N/A';
            const onTimeMetricString = tasksWithDueDate.length > 0
                ? `${deliveryOnTimeRate}% (${tasksDeliveredOnTime} de ${tasksWithDueDate.length} tarefas com data de entrega)`
                : "N/A (nenhuma tarefa com data de entrega)";
            
            const promptData = tasksWithComments.map(task => {
                const assignees = task.assignees.map(a => a.username).join(', ') || 'Ninguém';
                const completionTimestamp = Math.max(
                    parseInt(task.date_closed || '0', 10),
                    parseInt(task.date_done || '0', 10)
                );
                const realCompletionDate = completionTimestamp > 0 ? formatDate(completionTimestamp.toString()) : 'N/A';

                const relevantComments = task.comments && task.comments.length > 0
                    ? task.comments
                        // FIX: The `date` property on a ClickUpComment is a number, not a string.
                        // `parseInt` is unnecessary and causes a type error. `new Date()` can handle the number directly.
                        .map(c => `[${new Date(c.date).toLocaleDateString('pt-BR')}] ${c.user.username}: ${c.comment_text}`)
                        .join('\n')
                    : 'Nenhum comentário.';

                const truncatedComments = relevantComments.substring(0, 500) + (relevantComments.length > 500 ? '...' : '');

                const taskTypeName = task.custom_item_id
                    ? customTaskTypes.find(type => parseInt(type.id, 10) === task.custom_item_id)?.name || 'Tipo Desconhecido'
                    : 'Task Padrão';

                return `
- Título da Tarefa: "${task.name}"
- Tipo da Tarefa: ${taskTypeName}
- Status: ${task.status.status}
- Responsáveis: ${assignees}
- Prioridade: ${task.priority ? task.priority.priority : 'Nenhuma'}
- Data de Início (Planejada): ${formatDate(task.start_date)}
- Data de Entrega (Planejada): ${formatDate(task.due_date)}
- Data de Conclusão (Real): ${realCompletionDate}
- Data da Última Atualização: ${formatDate(task.date_updated)}
- Tempo Estimado: ${formatMilliseconds(task.time_estimate)}
- Tempo Realizado: ${formatMilliseconds(task.time_spent)}
- Descrição: ${task.description ? task.description.substring(0, 200) + '...' : 'Nenhuma descrição.'}
- Comentários Relevantes: ${truncatedComments}
- Link: ${task.url}`
            }).join('\n\n');

            const personName = selectedUser ? users.find(u => u.id.toString() === selectedUser)?.username : "a equipe";
            const sprintName = lists.find(l => l.id === selectedList)?.name;

            const sprintDates = tasksWithComments.reduce((acc, task) => {
                const start = task.start_date ? parseInt(task.start_date, 10) : null;
                const due = task.due_date ? parseInt(task.due_date, 10) : null;
                if (start && (start < acc.minStart || acc.minStart === 0)) acc.minStart = start;
                if (due && (due > acc.maxDue || acc.maxDue === 0)) acc.maxDue = due;
                return acc;
            }, { minStart: 0, maxDue: 0 });

            const sprintStartDate = sprintDates.minStart ? new Date(sprintDates.minStart).toLocaleDateString('pt-BR') : "Não definida";
            const sprintEndDate = sprintDates.maxDue ? new Date(sprintDates.maxDue).toLocaleDateString('pt-BR') : "Não definida";

            let chartInstructions = '';
            if (selectedCharts.length > 0 || customChartRequest) {
                chartInstructions = `
**Capacidade de Geração de Gráficos:**
- Para cada gráfico solicitado, você DEVE gerar um bloco de código JSON formatado como \`\`\`gemini-chart ... \`\`\`.
- O JSON DEVE ser estritamente válido, sem vírgulas extras no final de listas ou objetos.
- Tipos de gráficos suportados: "pie", "bar", "doughnut", "line".
- O JSON deve seguir esta estrutura EXATA (exemplo para um gráfico de barras):
  \`\`\`json
  {
    "type": "bar",
    "title": "Título do Gráfico",
    "data": {
      "labels": ["Label 1", "Label 2"],
      "datasets": [{
        "label": "Dataset 1",
        "data": [10, 20]
      }]
    }
  }
  \`\`\`
- Gere os seguintes gráficos solicitados:
${selectedCharts.map(chartId => `- ${chartOptions.find(opt => opt.id === chartId)?.label || ''}`).join('\n')}
${customChartRequest ? `- Gráfico personalizado: "${customChartRequest}"` : ''}

**Instruções Específicas para Gráficos:**
- **Burndown/Burnup:** Use a "Data de Conclusão (Real)" ou "Data da Última Atualização" para calcular o progresso diário entre ${sprintStartDate} e ${sprintEndDate}.
- **Desempenho por Responsável:** Crie um gráfico de barras agrupadas mostrando "Tempo Estimado" vs. "Tempo Realizado" para cada responsável.
`;
            }

            const userPerspective = selectedUser ? `para o membro da equipe "${personName}"` : `para a equipe`;
            // @ts-ignore
            const profileInstruction = promptProfiles[selectedProfile].instructions;
            // @ts-ignore
            const profileLabel = promptProfiles[selectedProfile].label;
            
            const finalPrompt = `
**Análise de Desempenho de Sprint para ${profileLabel}**

**Contexto:**
Você está analisando os dados da sprint "${sprintName}" do ClickUp ${userPerspective}.
**Seu Objetivo Principal:** ${profileInstruction}

**Métricas Chave da Sprint:**
- **Período da Sprint (planejado):** De ${sprintStartDate} a ${sprintEndDate}
- **Tempo Total Estimado:** ${formatMilliseconds(totalTimeEstimate)}
- **Tempo Total Realizado:** ${formatMilliseconds(totalTimeSpent)}
- **Taxa de Entrega no Prazo:** ${onTimeMetricString}

**Instrução Adicional do Usuário:**
${summaryInstructions || "Nenhuma instrução específica fornecida."}

${chartInstructions}

**Seu Resumo DEVE Conter as Seguintes Análises (adapte a profundidade e o foco ao perfil solicitado):**

**1. Resumo Executivo (foco em ${profileLabel}):**
   - Inicie com uma avaliação geral da sprint.
   - Analise se as tarefas foram concluídas ("Data de Conclusão (Real)") dentro do período planejado da sprint. Use a "Data de Início (Planejada)" para contextualizar quando o trabalho deveria ter começado.
   - Compare o tempo estimado vs. realizado e comente sobre a taxa de entrega no prazo, comparando a "Data de Conclusão (Real)" com a "Data de Entrega (Planejada)".

**2. Análise de Tarefas (por Tipo):**
   - Use o campo "Tipo da Tarefa" para classificar e contar as tarefas. Considere a seguinte categorização:
     - **Bugs Reportados por Clientes:** Tarefas com o tipo "Bug".
     - **Bugs Internos (Fixes):** Tarefas com o tipo "Fix".
     - Outros tipos (como "Task Padrão", "Story", etc.) devem ser contados separadamente.
   - Apresente uma contagem e comente sobre a proporção entre os tipos de tarefa (ex: bugs vs. novas funcionalidades), avaliando a qualidade e o foco da sprint.

**3. Entregas e Destaques:**
   - Liste as realizações mais importantes da sprint, considerando a perspectiva do perfil (valor de negócio para Delivery Lead, solução técnica para Tech Lead, etc.).

**4. Análise de Desempenho e Desvios (Planejado vs. Real):**
   - Identifique TODAS as tarefas entregues fora do prazo, comparando a "Data de Conclusão (Real)" com a "Data de Entrega (Planejada)".
   - Crie duas sub-listas claras:
     - **Tarefas que Excederam o Estimado:** Identifique TODAS as tarefas onde o tempo realizado foi maior que o estimado.
     - **Tarefas Concluídas Abaixo do Estimado:** Identifique tarefas onde o tempo realizado foi menor.
   - Analise as possíveis causas, especialmente para o perfil de Team Lead ou Tech Lead.

**5. Pontos de Atenção e Riscos Potenciais:**
   - Com base nos desvios de estimativa e atrasos, e principalmente analisando os "Comentários Relevantes", infira quais foram os principais desafios. Procure por palavras-chave como "bloqueado", "problema", "ajuda", "dúvida", "impedimento" para identificar gargalos.

**6. Conclusão e Recomendações:**
   - Finalize com uma conclusão e sugira ações para a próxima sprint, personalizadas para o público-alvo (melhoria de processo para Team Lead, práticas técnicas para Tech Lead, etc.).

**Formato:** Use Markdown, com títulos (##), listas (-), e negrito (**) para clareza.

**Dados das Tarefas para Análise:**
---
${promptData}
            `;
            
            const generatedSummary = await generateSummary(finalPrompt, activeGeminiApiKey);
            setSummary(generatedSummary);

        } catch (e) {
            if (e instanceof Error) setError(e.message);
        } finally {
            setIsGenerating(false);
        }
    };

    const handleDownloadDocx = () => {
        const sprintName = lists.find(l => l.id === selectedList)?.name.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'sprint';
        const personName = selectedUser ? users.find(u => u.id.toString() === selectedUser)?.username.replace(/[^a-z0-9]/gi, '_').toLowerCase() : 'geral';
        const filename = `resumo_sprint_${sprintName}_${personName}.docx`;

        const summaryHtml = parsedSummary.map(item => {
            if (item.type === 'text') {
                return window.marked.parse(item.content);
            }
            if (item.type === 'chart') {
                return `<p style="border:1px solid #ccc; padding:10px; background-color:#f8f8f8; text-align:center;"><strong>[Gráfico: ${item.content.title}]</strong></p>`;
            }
            return '';
        }).join('');

        const styledContent = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="UTF-8">
                <style>
                    body { font-family: Arial, sans-serif; font-size: 11pt; }
                    h1, h2, h3, h4, h5, h6 { font-weight: bold; margin-top: 12pt; margin-bottom: 6pt; }
                    h1 { font-size: 16pt; }
                    h2 { font-size: 14pt; }
                    h3 { font-size: 12pt; }
                    p { margin-bottom: 10pt; line-height: 1.5; }
                    ul, ol { margin-bottom: 10pt; padding-left: 40px; }
                    li { margin-bottom: 4pt; }
                    pre, code { font-family: 'Courier New', Courier, monospace; font-size: 10pt; background-color: #f1f1f1; padding: 2px 4px; border-radius: 3px; }
                    blockquote { border-left: 2px solid #cccccc; padding-left: 10px; margin-left: 5px; color: #555555; }
                </style>
            </head>
            <body>
                ${summaryHtml}
            </body>
            </html>`;
        
        const converted = window.htmlDocx.asBlob(styledContent);
        window.saveAs(converted, filename);
    };

    const mappedTeams = useMemo(() => teams.map(t => ({ value: t.id, label: t.name })), [teams]);
    const mappedUsers = useMemo(() => users.map(u => ({ value: u.id.toString(), label: u.username })), [users]);
    const mappedSpaces = useMemo(() => spaces.map(s => ({ value: s.id, label: s.name })), [spaces]);
    const mappedFolders = useMemo(() => folders.map(f => ({ value: f.id, label: f.name })), [folders]);
    const mappedLists = useMemo(() => lists.map(l => ({ value: l.id, label: l.name })), [lists]);


    return (
        <>
            <div className="container mx-auto p-4 md:p-8 max-w-4xl">
                <header className="text-center mb-8">
                    <h1 className="text-3xl md:text-4xl font-bold text-gray-900">Gerador de Resumo de Sprints</h1>
                    <p className="text-gray-600 mt-2">Use o Gemini para criar resumos automáticos das suas tarefas do ClickUp.</p>
                </header>

                <main className="bg-white p-6 rounded-2xl shadow-lg">
                    <div className="mb-6 border-b pb-6">
                        <h2 className="text-xl font-semibold mb-3">1. Configuração da API</h2>
                        <div className="space-y-4">
                            <div>
                                <label htmlFor="clickup-api-key" className="block text-sm font-medium text-gray-700 mb-1">ClickUp API Key</label>
                                <input
                                    type="password"
                                    id="clickup-api-key"
                                    className="w-full p-2 border border-gray-300 rounded-lg shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                    placeholder="Cole sua chave de API do ClickUp aqui"
                                    value={clickupApiKey}
                                    onChange={(e) => setClickupApiKey(e.target.value)}
                                />
                            </div>
                            {/* REVERT: Re-added Gemini API Key input field. */}
                            <div>
                                <label htmlFor="gemini-api-key" className="block text-sm font-medium text-gray-700 mb-1">Gemini API Key</label>
                                <input
                                    type="password"
                                    id="gemini-api-key"
                                    className="w-full p-2 border border-gray-300 rounded-lg shadow-sm focus:ring-2 focus:ring-green-500 focus:border-green-500"
                                    placeholder="Cole sua chave de API do Gemini aqui"
                                    value={geminiApiKey}
                                    onChange={(e) => setGeminiApiKey(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="flex items-center justify-between mt-4">
                            <button onClick={handleApiKeySave} className="bg-blue-600 text-white font-semibold py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors shadow disabled:bg-gray-400" disabled={!clickupApiKey || isLoading}>
                                {isLoading ? 'Carregando...' : 'Salvar e Carregar Dados'}
                            </button>
                            {/* REVERT: Reverted help link text. */}
                            <button onClick={() => setIsHelpModalOpen(true)} className="text-sm text-blue-600 hover:underline">Precisa de ajuda para encontrar as chaves?</button>
                        </div>
                    </div>

                    {isLoading && <Loader message={loaderMessage} />}
                    {error && <div className="p-4 my-4 bg-red-100 text-red-700 border border-red-300 rounded-lg">{error}</div>}

                    {isDataLoaded && !isLoading && (
                        <>
                            <div id="filters-section" className="mb-6">
                                <h2 className="text-xl font-semibold mb-4">2. Selecione os Filtros</h2>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <SelectInput id="teams-select" label="Time" value={selectedTeam} options={mappedTeams} placeholder="Selecione um time" onChange={e => { setSelectedTeam(e.target.value); setSelectedSpace(''); setSelectedFolder(''); setSelectedList(''); setUsers([]); setSpaces([]); setFolders([]); setLists([]); setCustomTaskTypes([]); }} />
                                    <SelectInput id="users-select" label="Pessoa (Opcional)" value={selectedUser} options={mappedUsers} placeholder="Resumo geral da sprint" disabled={!selectedTeam} onChange={e => setSelectedUser(e.target.value)} />
                                    <SelectInput id="spaces-select" label="Espaço" value={selectedSpace} options={mappedSpaces} placeholder="Selecione um espaço" disabled={!selectedTeam} onChange={e => { setSelectedSpace(e.target.value); setSelectedFolder(''); setSelectedList(''); setFolders([]); setLists([]); }} />
                                    <SelectInput id="folders-select" label="Diretório" value={selectedFolder} options={mappedFolders} placeholder="Selecione um diretório" disabled={!selectedSpace} onChange={e => { setSelectedFolder(e.target.value); setSelectedList(''); setLists([]); }} />
                                    <SelectInput id="lists-select" label="Sprint / Lista" value={selectedList} options={mappedLists} placeholder="Selecione uma sprint" disabled={!selectedFolder} onChange={e => setSelectedList(e.target.value)} className="md:col-span-2" />
                                </div>
                            </div>
                            
                            <div id="options-section" className="border-t pt-6">
                                <h2 className="text-xl font-semibold mb-4">3. Opções do Resumo</h2>
                                <div className="space-y-4">
                                     <div>
                                        <SelectInput 
                                            id="profile-select"
                                            label="Perfil do Resumo"
                                            value={selectedProfile}
                                            onChange={e => setSelectedProfile(e.target.value)}
                                            options={mappedProfiles}
                                            placeholder="Selecione um perfil"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700">Gráficos Pré-definidos</label>
                                        <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                                            {chartOptions.map(option => (
                                                <div key={option.id} className="flex items-center">
                                                    <input
                                                        type="checkbox"
                                                        id={option.id}
                                                        checked={selectedCharts.includes(option.id)}
                                                        onChange={handleChartSelectionChange}
                                                        className="h-4 w-4 text-green-600 border-gray-300 rounded focus:ring-green-500"
                                                    />
                                                    <label htmlFor={option.id} className="ml-2 block text-sm text-gray-900">{option.label}</label>
                                                </div>
                                            ))}
                                        </div>
                                        <p className="text-xs text-gray-500 mt-2">
                                            <strong>Nota:</strong> Para maior precisão nos gráficos de Burndown/Burnup, configure seus status de conclusão (ex: "Done") como um tipo de status "Closed" no ClickUp. Isso garante que a data de conclusão seja registrada corretamente.
                                        </p>
                                    </div>
                                    <div>
                                        <label htmlFor="custom-chart-request" className="block text-sm font-medium text-gray-700">Descreva um Gráfico Personalizado (Opcional)</label>
                                        <textarea id="custom-chart-request" rows={2} className="mt-1 block w-full p-2 border border-gray-300 rounded-lg shadow-sm focus:ring-2 focus:ring-green-500" placeholder="Ex: Gráfico de pizza mostrando tarefas por prioridade." value={customChartRequest} onChange={e => setCustomChartRequest(e.target.value)}></textarea>
                                    </div>
                                     <div>
                                        <label htmlFor="summary-instructions" className="block text-sm font-medium text-gray-700">Instruções Adicionais para o Resumo (Opcional)</label>
                                        <textarea id="summary-instructions" rows={2} className="mt-1 block w-full p-2 border border-gray-300 rounded-lg shadow-sm focus:ring-2 focus:ring-green-500" placeholder="Ex: Foque nos impedimentos e desafios." value={summaryInstructions} onChange={e => setSummaryInstructions(e.target.value)}></textarea>
                                    </div>
                                </div>
                            </div>

                            {/* REVERT: Re-added geminiApiKey to disabled condition. */}
                            <button id="generate-summary" className="mt-6 w-full bg-green-600 text-white font-bold py-3 px-4 rounded-lg hover:bg-green-700 transition-colors shadow-md text-lg disabled:bg-gray-400 disabled:cursor-not-allowed" disabled={!selectedList || !geminiApiKey || isGenerating} onClick={handleGenerateSummary}>
                                {isGenerating ? 'Gerando...' : 'Gerar Resumo com Gemini'}
                            </button>
                        </>
                    )}

                    <div id="result-section" className="mt-8">
                        <div className="flex justify-between items-center border-t pt-6 mb-4">
                            <h2 className="text-xl font-semibold">4. Resumo Gerado</h2>
                            {summary && !isGenerating && (
                                <button onClick={handleDownloadDocx} className="bg-indigo-600 text-white font-semibold py-2 px-4 rounded-lg hover:bg-indigo-700 transition-colors shadow">
                                    Baixar DOCX
                                </button>
                            )}
                        </div>
                        {isGenerating && <Loader message={loaderMessage} />}
                        
                        <div id="summary-output" className="p-6 bg-gray-50 border border-gray-200 rounded-lg min-h-[100px]">
                            {parsedSummary.length > 0 ? (
                                parsedSummary.map((item, index) => {
                                    if (item.type === 'text') {
                                        return <div key={index} className="prose prose-sm max-w-none" dangerouslySetInnerHTML={{ __html: window.marked.parse(item.content) }} />;
                                    }
                                    if (item.type === 'chart') {
                                        return <ChartRenderer key={index} chartData={item.content} />;
                                    }
                                    return null;
                                })
                            ) : (
                                !isGenerating && <p className="text-gray-500">O resumo aparecerá aqui.</p>
                            )}
                        </div>
                    </div>
                </main>
            </div>
            <HelpModal isOpen={isHelpModalOpen} onClose={() => setIsHelpModalOpen(false)} />
        </>
    );
};

export default App;