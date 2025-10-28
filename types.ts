export interface ClickUpUser {
  id: number;
  username: string;
  email: string;
  color: string;
  profilePicture: string | null;
}

export interface ClickUpMember {
  user: ClickUpUser;
}

export interface ClickUpTeam {
  id: string;
  name: string;
  color: string;
  avatar: string | null;
  members: ClickUpMember[];
}

export interface ClickUpSpace {
  id: string;
  name: string;
}

export interface ClickUpFolder {
  id: string;
  name: string;
}

export interface ClickUpList {
  id: string;
  name: string;
}

export interface ClickUpAssignee {
  id: number;
  username: string;
}

export interface ClickUpStatus {
  status: string;
  color: string;
}

export interface ClickUpPriority {
  priority: string;
  color: string;
}

export interface ClickUpTask {
  id: string;
  name: string;
  description: string | null;
  status: ClickUpStatus;
  assignees: ClickUpAssignee[];
  comments?: ClickUpComment[];
  time_estimate?: number;
  time_spent?: number;
  priority: ClickUpPriority | null;
  start_date: string | null;
  due_date: string | null;
  date_updated: string | null;
  date_closed: string | null;
  date_done?: string | null;
  url: string;
  custom_item_id?: number | null;
}

export interface ClickUpComment {
  id: string;
  comment_text: string;
  user: ClickUpUser;
  date: number;
}


export interface ChartData {
  type: 'bar' | 'pie' | 'doughnut' | 'line';
  title: string;
  data: {
    labels: string[];
    datasets: {
      label: string;
      data: number[];
      // FIX: Allow string or string array for backgroundColor and borderColor to match Chart.js types
      // and resolve type errors in ChartRenderer.tsx.
      backgroundColor?: string | string[];
      borderColor?: string | string[];
      borderWidth?: number;
    }[];
  };
}

export interface ClickUpCustomTaskType {
  id: string;
  name: string;
}
