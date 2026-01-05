// 상위 Task 상태 (Goal / Project 단위)
export type ParentTaskStatus = 'PLANNED' | 'IN_PROGRESS' | 'DONE';

// 하위 Task 상태 (Action 단위)
export type SubTaskStatus = 'PLANNED' | 'RUNNING' | 'PAUSED' | 'DONE';

// 로그 이벤트 타입
export type LogEventType = 'START' | 'PAUSE' | 'RESUME' | 'DONE';

// 로그 이벤트 원인
export type LogReason = 'USER' | 'AUTO';

// 하위 Task 로그 이벤트
export interface SubTaskLog {
	taskId: string;
	type: LogEventType;
	timestamp: number;
	reason?: LogReason;
}

// 하위 Task (Action 단위, 핵심)
export interface SubTask {
	id: string;
	title: string;
	status: SubTaskStatus;
	description?: string;
	// 시간 측정 관련
	totalElapsedTime: number; // 총 경과 시간 (밀리초)
	lastStartTime?: number; // 마지막 시작 시간 (RUNNING 상태일 때만 존재)
	logs: SubTaskLog[]; // 이벤트 로그
}

// 상위 Task (Goal / Project 단위)
export interface ParentTask {
	id: string;
	title: string;
	description?: string;
	status: ParentTaskStatus;
	subTasks: SubTask[];
	// 시간 관련
	startDate?: string; // 시작일
	endDate?: string; // 종료일
	// 상태 변경 시점 로그 (Kanban / Timeline 시각화용)
	statusLogs: {
		status: ParentTaskStatus;
		timestamp: number;
	}[];
	createdAt: string;
	updatedAt: string;
}

// 목록 (List) - 여러 작업들을 포함하는 구분
export interface TaskList {
	id: string;
	title: string;
	description?: string;
	tasks: ParentTask[];
	createdAt: string;
	updatedAt: string;
}
