import { GoogleGenAI, Type } from "@google/genai";
import type { ClickUpTask } from "../types";

// Interface para o resumo estruturado de cada tarefa
export interface StructuredTaskSummary {
    id: string;
    name: string;
    url: string;
    summary: string;
    numericalAnalysis: string;
    mainChallenge: string;
    assignees: string[];
    taskType: string;
    status: string;
}

const getAIClient = (apiKey: string) => {
    if (!apiKey) {
        throw new Error("A chave da API Gemini não foi fornecida.");
    }
    return new GoogleGenAI({ apiKey });
};


/**
 * ETAPA 1: MAP - Processa uma lista de tarefas em paralelo para gerar resumos estruturados.
 */
export const generateTaskSummaries = async (
    tasks: ClickUpTask[], 
    customTaskTypes: {id: string, name: string}[],
    apiKey: string, 
    onProgress: (progress: number, total: number) => void
): Promise<StructuredTaskSummary[]> => {
    const ai = getAIClient(apiKey);
    let completedCount = 0;

    const summaryPromises = tasks.map(async (task) => {
        const assignees = task.assignees.map(a => a.username).join(', ') || 'Ninguém';
        const completionTimestamp = Math.max(
            parseInt(task.date_closed || '0', 10),
            parseInt(task.date_done || '0', 10)
        );
        const isLate = task.due_date && completionTimestamp > parseInt(task.due_date, 10);
        
        const relevantComments = task.comments && task.comments.length > 0
            ? task.comments
                .map(c => `[${new Date(c.date).toLocaleDateString('pt-BR')}] ${c.user.username}: ${c.comment_text}`)
                .join('\n')
            : 'Nenhum comentário.';
        
        const taskTypeName = task.custom_item_id
            ? customTaskTypes.find(type => parseInt(type.id, 10) === task.custom_item_id)?.name || 'Tipo Desconhecido'
            : 'Task Padrão';

        const taskDataContext = `
- Título: "${task.name}"
- Status: ${task.status.status}
- Responsáveis: ${assignees}
- Tempo Estimado: ${task.time_estimate ? (task.time_estimate / 3600000).toFixed(1) + 'h' : 'N/A'}
- Tempo Realizado: ${task.time_spent ? (task.time_spent / 3600000).toFixed(1) + 'h' : 'N/A'}
- Data de Entrega Planejada: ${task.due_date ? new Date(parseInt(task.due_date, 10)).toLocaleDateString('pt-BR') : 'N/A'}
- Data de Conclusão Real: ${completionTimestamp > 0 ? new Date(completionTimestamp).toLocaleDateString('pt-BR') : 'N/A'}
- Foi entregue com atraso?: ${isLate ? 'Sim' : 'Não'}
- Descrição: ${task.description ? task.description.substring(0, 200) + '...' : 'Nenhuma.'}
- Comentários: ${relevantComments.substring(0, 500)}
        `;

        const prompt = `
Analise os dados da tarefa a seguir e extraia as informações solicitadas no formato JSON.

**Dados da Tarefa:**
${taskDataContext}

**Sua Tarefa:**
Responda APENAS com um objeto JSON válido que siga o schema abaixo.

**Schema JSON:**
- summary: Um resumo de uma frase sobre o que foi feito na tarefa.
- numericalAnalysis: Uma análise curta comparando tempo estimado vs. realizado e se a entrega foi feita no prazo.
- mainChallenge: O principal desafio, problema ou ponto de bloqueio identificado a partir dos comentários ou da análise numérica (Ex: "Excedeu a estimativa em 4h", "Atrasou 2 dias", "Bloqueado por dependência externa"). Se nenhum desafio for óbvio, retorne "Nenhum desafio aparente".
`;
        try {
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash',
                contents: prompt,
                config: {
                    responseMimeType: 'application/json',
                    responseSchema: {
                        type: Type.OBJECT,
                        properties: {
                            summary: { type: Type.STRING },
                            numericalAnalysis: { type: Type.STRING },
                            mainChallenge: { type: Type.STRING },
                        }
                    }
                }
            });

            const jsonResponse = JSON.parse(response.text);
            
            onProgress(++completedCount, tasks.length);

            return {
                id: task.id,
                name: task.name,
                url: task.url,
                summary: jsonResponse.summary,
                numericalAnalysis: jsonResponse.numericalAnalysis,
                mainChallenge: jsonResponse.mainChallenge,
                assignees: task.assignees.map(a => a.username),
                taskType: taskTypeName,
                status: task.status.status,
            };

        } catch (error) {
            console.error(`Erro ao processar a tarefa ${task.id}:`, error);
            onProgress(++completedCount, tasks.length);
            // Retorna um objeto de fallback em caso de erro para não quebrar o processo
            return {
                id: task.id,
                name: task.name,
                url: task.url,
                summary: "Erro ao analisar esta tarefa.",
                numericalAnalysis: "N/A",
                mainChallenge: "N/A",
                assignees: task.assignees.map(a => a.username),
                taskType: taskTypeName,
                status: task.status.status,
            };
        }
    });

    return Promise.all(summaryPromises);
};


/**
 * ETAPA 2: REDUCE - Gera o relatório final consolidado a partir dos resumos estruturados.
 */
export const generateFinalSummary = async (prompt: string, apiKey: string): Promise<string> => {
    const ai = getAIClient(apiKey);
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
        });
        
        return response.text;

    } catch (error) {
        console.error("Error generating final summary with Gemini:", error);
        if (error instanceof Error) {
            throw new Error(`Erro da API Gemini: ${error.message}`);
        }
        throw new Error("Ocorreu um erro desconhecido ao contatar a API Gemini.");
    }
};