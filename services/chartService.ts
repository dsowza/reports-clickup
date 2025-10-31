import type { ChartData, ClickUpTask } from '../types';

const chartColors = {
    pie: [
        '#4285F4', // Google Blue
        '#DB4437', // Google Red
        '#F4B400', // Google Yellow
        '#0F9D58', // Google Green
        '#9C27B0', // Purple
        '#FF6D00', // Orange
        '#757575', // Grey
    ],
    barBlue: 'rgba(66, 133, 244, 0.8)',
    barRed: 'rgba(219, 68, 55, 0.8)',
};


const formatMillisecondsForChart = (ms: number): number => {
    if (!ms) return 0;
    return parseFloat((ms / (1000 * 60 * 60)).toFixed(2)); // return in hours
};

export const generateStatusDistributionChart = (tasks: ClickUpTask[]): ChartData => {
    const statusCounts: { [key: string]: number } = {};
    tasks.forEach(task => {
        const status = task.status.status;
        statusCounts[status] = (statusCounts[status] || 0) + 1;
    });

    const labels = Object.keys(statusCounts);
    const data = Object.values(statusCounts);

    return {
        type: 'pie',
        title: 'Distribuição de Tarefas por Status',
        data: {
            labels,
            datasets: [{
                label: 'Tarefas',
                data,
                backgroundColor: chartColors.pie.slice(0, labels.length),
            }],
        },
    };
};

export const generateAssigneePerformanceChart = (tasks: ClickUpTask[]): ChartData => {
    const performanceData: { [key: string]: { estimated: number, spent: number } } = {};

    tasks.forEach(task => {
        if (task.assignees.length > 0) {
            task.assignees.forEach(assignee => {
                const username = assignee.username;
                if (!performanceData[username]) {
                    performanceData[username] = { estimated: 0, spent: 0 };
                }
                performanceData[username].estimated += formatMillisecondsForChart(task.time_estimate || 0);
                performanceData[username].spent += formatMillisecondsForChart(task.time_spent || 0);
            });
        }
    });

    const labels = Object.keys(performanceData);
    const estimatedData = labels.map(label => performanceData[label].estimated);
    const spentData = labels.map(label => performanceData[label].spent);

    return {
        type: 'bar',
        title: 'Desempenho por Responsável (Horas)',
        data: {
            labels,
            datasets: [
                {
                    label: 'Tempo Estimado (h)',
                    data: estimatedData,
                    backgroundColor: chartColors.barBlue,
                },
                {
                    label: 'Tempo Realizado (h)',
                    data: spentData,
                    backgroundColor: chartColors.barRed,
                }
            ],
        },
    };
};
