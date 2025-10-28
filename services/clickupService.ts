
import type { ClickUpTeam, ClickUpSpace, ClickUpFolder, ClickUpList, ClickUpTask, ClickUpComment, ClickUpTaskHistoryItem } from '../types';

const CLICKUP_API_BASE = 'https://api.clickup.com/api/v2';

const fetchClickUp = async <T,>(endpoint: string, apiKey: string): Promise<T> => {
    const headers = {
        'Authorization': apiKey,
        'Content-Type': 'application/json'
    };
    const response = await fetch(`${CLICKUP_API_BASE}${endpoint}`, { headers });
    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`ClickUp API Error: ${errorData.err} (Code: ${errorData.ECODE})`);
    }
    return await response.json() as T;
};

export const getTeams = async (apiKey: string): Promise<ClickUpTeam[]> => {
    const data = await fetchClickUp<{ teams: ClickUpTeam[] }>('/team', apiKey);
    return data.teams;
};

export const getSpaces = async (apiKey: string, teamId: string): Promise<ClickUpSpace[]> => {
    const data = await fetchClickUp<{ spaces: ClickUpSpace[] }>(`/team/${teamId}/space?archived=false`, apiKey);
    return data.spaces;
};

export const getFolders = async (apiKey: string, spaceId: string): Promise<ClickUpFolder[]> => {
    const data = await fetchClickUp<{ folders: ClickUpFolder[] }>(`/space/${spaceId}/folder?archived=false`, apiKey);
    return data.folders;
};

export const getLists = async (apiKey: string, folderId: string): Promise<ClickUpList[]> => {
    const data = await fetchClickUp<{ lists: ClickUpList[] }>(`/folder/${folderId}/list?archived=false`, apiKey);
    return data.lists;
};

export const getTasksForList = async (apiKey: string, listId: string): Promise<ClickUpTask[]> => {
    let allTasks: ClickUpTask[] = [];
    let page = 0;
    let hasMoreTasks = true;

    while (hasMoreTasks) {
        const endpoint = `/list/${listId}/task?archived=false&include_closed=true&subtasks=true&page=${page}&include_timl=true`;
        const tasksData = await fetchClickUp<{ tasks: ClickUpTask[] }>(endpoint, apiKey);
        
        if (tasksData.tasks && tasksData.tasks.length > 0) {
            allTasks = allTasks.concat(tasksData.tasks);
            page++;
        } else {
            hasMoreTasks = false;
        }
    }
    return allTasks;
};

export const getTaskComments = async (apiKey: string, taskId: string): Promise<ClickUpComment[]> => {
    const data = await fetchClickUp<{ comments: ClickUpComment[] }>(`/task/${taskId}/comment`, apiKey);
    return data.comments;
};

export const getTaskHistory = async (apiKey: string, taskId: string): Promise<ClickUpTaskHistoryItem[]> => {
    const data = await fetchClickUp<{ history: ClickUpTaskHistoryItem[] }>(`/task/${taskId}/history`, apiKey);
    // Filter for status changes only, as they are relevant for start/end date analysis
    return data.history.filter(item => item.field === 'status');
};
