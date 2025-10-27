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
  due_date: string | null;
  url: string;
}

export interface ClickUpComment {
  id: string;
  comment_text: string;
  user: ClickUpUser;
  date: number;
}