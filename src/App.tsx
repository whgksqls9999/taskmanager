import { useState, useEffect, useCallback, useRef } from 'react';
import {
	TaskList,
	ParentTask,
	SubTask,
	SubTaskStatus,
	LogEventType,
} from './types';
import { loadTaskLists, saveTaskLists } from './storage';
import { HistoryPage } from './HistoryPage';
import { GanttPage } from './GanttPage';
import { formatTime } from './utils';
import { getCurrentWindow } from '@tauri-apps/api/window';
import './App.css';

// 상위 Task 상태별 색상
const parentStatusConfig: Record<
	ParentTask['status'],
	{ label: string; color: string; bgColor: string }
> = {
	PLANNED: { label: '예정', color: '#6b7280', bgColor: '#f3f4f6' },
	IN_PROGRESS: { label: '진행중', color: '#3b82f6', bgColor: '#dbeafe' },
	DONE: { label: '완료', color: '#10b981', bgColor: '#d1fae5' },
};

// 하위 Task 상태별 색상
const subTaskStatusConfig: Record<
	SubTaskStatus,
	{ label: string; color: string; bgColor: string }
> = {
	PLANNED: { label: '예정', color: '#6b7280', bgColor: '#f3f4f6' },
	RUNNING: { label: '실행중', color: '#10b981', bgColor: '#d1fae5' },
	PAUSED: { label: '일시정지', color: '#f59e0b', bgColor: '#fef3c7' },
	DONE: { label: '완료', color: '#6366f1', bgColor: '#e0e7ff' },
};

// 생성/수정 폼 컴포넌트
function CreateForm({
	type,
	onSubmit,
	onCancel,
	initialData,
}: {
	type: 'list' | 'task' | 'subtask';
	onSubmit: (data: { title: string; description?: string }) => void;
	onCancel: () => void;
	initialData?: { title: string; description?: string };
}) {
	const [title, setTitle] = useState(initialData?.title || '');
	const [description, setDescription] = useState(
		initialData?.description || ''
	);

	// initialData가 변경되면 폼 값 업데이트
	useEffect(() => {
		if (initialData) {
			setTitle(initialData.title || '');
			setDescription(initialData.description || '');
		}
	}, [initialData]);

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		if (title.trim()) {
			onSubmit({
				title: title.trim(),
				description: description.trim() || undefined,
			});
			if (!initialData) {
				// 생성 모드일 때만 폼 초기화
				setTitle('');
				setDescription('');
			}
		}
	};

	const labels = {
		list: {
			title: '목록 제목',
			description: '목록 설명',
			button: initialData ? '목록 수정' : '목록 생성',
		},
		task: {
			title: '작업 제목',
			description: '작업 설명',
			button: initialData ? '작업 수정' : '작업 생성',
		},
		subtask: {
			title: '하위 작업 제목',
			description: '하위 작업 설명',
			button: initialData ? '하위 작업 수정' : '하위 작업 생성',
		},
	};

	const label = labels[type];

	return (
		<form className='create-form' onSubmit={handleSubmit}>
			<div className='form-group'>
				<label>{label.title} *</label>
				<input
					type='text'
					value={title}
					onChange={(e) => setTitle(e.target.value)}
					placeholder={`${label.title}을 입력하세요`}
					required
					autoFocus
				/>
			</div>
			<div className='form-group'>
				<label>{label.description}</label>
				<textarea
					value={description}
					onChange={(e) => setDescription(e.target.value)}
					placeholder={`${label.description}을 입력하세요 (선택사항)`}
					rows={3}
				/>
			</div>
			<div className='form-actions'>
				<button type='submit' className='btn btn-primary'>
					{label.button}
				</button>
				<button
					type='button'
					className='btn btn-secondary'
					onClick={onCancel}
				>
					취소
				</button>
			</div>
		</form>
	);
}

// 하위 Task 컴포넌트
function SubTaskItem({
	subTask,
	onStart,
	onPause,
	onResume,
	onDone,
	onUpdate,
	currentElapsedTime,
}: {
	subTask: SubTask;
	onStart: () => void;
	onPause: () => void;
	onResume: () => void;
	onDone: () => void;
	onUpdate?: (data: { title: string; description?: string }) => void;
	currentElapsedTime: number;
}) {
	const [showEdit, setShowEdit] = useState(false);
	const status = subTaskStatusConfig[subTask.status];
	const displayTime =
		subTask.status === 'RUNNING'
			? currentElapsedTime
			: subTask.totalElapsedTime;

	return (
		<div className='subtask-item'>
			{showEdit && onUpdate ? (
				<div className='create-form-container'>
					<CreateForm
						type='subtask'
						initialData={{
							title: subTask.title,
							description: subTask.description,
						}}
						onSubmit={(data) => {
							onUpdate(data);
							setShowEdit(false);
						}}
						onCancel={() => setShowEdit(false)}
					/>
				</div>
			) : (
				<>
					<div className='subtask-header'>
						<h4 className='subtask-title'>{subTask.title}</h4>
						<div className='subtask-controls'>
							<span className='time-display'>
								{formatTime(displayTime)}
							</span>
							<span
								className='status-badge'
								style={{
									color: status.color,
									backgroundColor: status.bgColor,
								}}
							>
								{status.label}
							</span>
							{onUpdate && (
								<button
									className='btn btn-small btn-secondary'
									onClick={() => setShowEdit(true)}
								>
									수정
								</button>
							)}
						</div>
					</div>
					{subTask.description && (
						<p className='subtask-description'>
							{subTask.description}
						</p>
					)}
					<div className='subtask-actions'>
						{subTask.status === 'PLANNED' && (
							<button className='btn btn-start' onClick={onStart}>
								시작
							</button>
						)}
						{subTask.status === 'RUNNING' && (
							<>
								<button
									className='btn btn-pause'
									onClick={onPause}
								>
									일시정지
								</button>
								<button
									className='btn btn-done'
									onClick={onDone}
								>
									완료
								</button>
							</>
						)}
						{subTask.status === 'PAUSED' && (
							<>
								<button
									className='btn btn-resume'
									onClick={onResume}
								>
									재개
								</button>
								<button
									className='btn btn-done'
									onClick={onDone}
								>
									완료
								</button>
							</>
						)}
						{subTask.status === 'DONE' && (
							<span className='done-indicator'>✓ 완료됨</span>
						)}
					</div>
					{subTask.logs.length > 0 && (
						<div className='subtask-logs'>
							<details>
								<summary>
									로그 보기 ({subTask.logs.length}개)
								</summary>
								<ul>
									{subTask.logs.map((log, idx) => (
										<li key={idx}>
											{log.type} -{' '}
											{new Date(
												log.timestamp
											).toLocaleString('ko-KR')}
											{log.reason &&
												` (${
													log.reason === 'USER'
														? '수동'
														: '자동'
												})`}
										</li>
									))}
								</ul>
							</details>
						</div>
					)}
				</>
			)}
		</div>
	);
}

// 상위 Task 카드 컴포넌트
function TaskCard({
	task,
	listId,
	onSubTaskAction,
	onCreateSubTask,
	onUpdateTask,
	onUpdateSubTask,
	currentElapsedTimes,
}: {
	task: ParentTask;
	listId: string;
	onSubTaskAction: (
		listId: string,
		taskId: string,
		subTaskId: string,
		action: 'START' | 'PAUSE' | 'RESUME' | 'DONE'
	) => void;
	onCreateSubTask: (
		listId: string,
		taskId: string,
		data: { title: string; description?: string }
	) => void;
	onUpdateTask: (
		listId: string,
		taskId: string,
		data: { title: string; description?: string }
	) => void;
	onUpdateSubTask: (
		listId: string,
		taskId: string,
		subTaskId: string,
		data: { title: string; description?: string }
	) => void;
	currentElapsedTimes: Record<string, number>;
}) {
	const [isExpanded, setIsExpanded] = useState(true);
	const [showCreateSubTask, setShowCreateSubTask] = useState(false);
	const [showEditTask, setShowEditTask] = useState(false);
	const status = parentStatusConfig[task.status];

	// 하위 작업 상태 통계
	const statusCounts = task.subTasks.reduce((acc, subTask) => {
		acc[subTask.status] = (acc[subTask.status] || 0) + 1;
		return acc;
	}, {} as Record<SubTaskStatus, number>);

	// 총 소요 시간 계산 (모든 하위 Task의 totalElapsedTime 합산)
	const totalTime = task.subTasks.reduce((sum, subTask) => {
		if (
			subTask.status === 'RUNNING' &&
			currentElapsedTimes[subTask.id] !== undefined
		) {
			return sum + currentElapsedTimes[subTask.id];
		}
		return sum + subTask.totalElapsedTime;
	}, 0);

	return (
		<div className='task-card'>
			<div
				className='task-header'
				onClick={() => setIsExpanded(!isExpanded)}
			>
				<div className='task-header-content'>
					<h2 className='task-title'>{task.title}</h2>
					<div className='task-meta'>
						<span
							className='status-badge'
							style={{
								color: status.color,
								backgroundColor: status.bgColor,
							}}
						>
							{status.label}
						</span>
						<span className='task-date'>
							{task.startDate && `시작: ${task.startDate}`}
							{task.endDate && ` / 종료: ${task.endDate}`}
						</span>
						<button
							className='btn btn-small btn-secondary'
							onClick={(e) => {
								e.stopPropagation();
								setShowEditTask(!showEditTask);
							}}
						>
							수정
						</button>
						<span className='expand-icon'>
							{isExpanded ? '▼' : '▶'}
						</span>
					</div>
				</div>
				{task.description && (
					<p className='task-description'>{task.description}</p>
				)}
				<div className='task-stats'>
					<span className='stat-item'>
						전체: {task.subTasks.length}개
					</span>
					<span className='stat-item time-stat'>
						총 시간: {formatTime(totalTime)}
					</span>
					{statusCounts.RUNNING > 0 && (
						<span className='stat-item running'>
							실행중: {statusCounts.RUNNING}개
						</span>
					)}
					{statusCounts.PAUSED > 0 && (
						<span className='stat-item paused'>
							일시정지: {statusCounts.PAUSED}개
						</span>
					)}
					{statusCounts.DONE > 0 && (
						<span className='stat-item done'>
							완료: {statusCounts.DONE}개
						</span>
					)}
				</div>
			</div>

			{isExpanded && (
				<div className='subtasks-container'>
					{showEditTask && (
						<div className='create-form-container'>
							<CreateForm
								type='task'
								initialData={{
									title: task.title,
									description: task.description,
								}}
								onSubmit={(data) => {
									onUpdateTask(listId, task.id, data);
									setShowEditTask(false);
								}}
								onCancel={() => setShowEditTask(false)}
							/>
						</div>
					)}
					<div className='subtasks-header'>
						<h3 className='subtasks-title'>하위 작업</h3>
						<button
							className='btn btn-small btn-primary'
							onClick={(e) => {
								e.stopPropagation();
								setShowCreateSubTask(!showCreateSubTask);
							}}
						>
							{showCreateSubTask ? '취소' : '+ 하위 작업 추가'}
						</button>
					</div>
					{showCreateSubTask && (
						<div className='create-form-container'>
							<CreateForm
								type='subtask'
								onSubmit={(data) => {
									onCreateSubTask(listId, task.id, data);
									setShowCreateSubTask(false);
								}}
								onCancel={() => setShowCreateSubTask(false)}
							/>
						</div>
					)}
					<div className='subtasks-list'>
						{task.subTasks.length > 0 ? (
							task.subTasks.map((subTask) => (
								<SubTaskItem
									key={subTask.id}
									subTask={subTask}
									onStart={() =>
										onSubTaskAction(
											listId,
											task.id,
											subTask.id,
											'START'
										)
									}
									onPause={() =>
										onSubTaskAction(
											listId,
											task.id,
											subTask.id,
											'PAUSE'
										)
									}
									onResume={() =>
										onSubTaskAction(
											listId,
											task.id,
											subTask.id,
											'RESUME'
										)
									}
									onDone={() =>
										onSubTaskAction(
											listId,
											task.id,
											subTask.id,
											'DONE'
										)
									}
									onUpdate={(data) =>
										onUpdateSubTask(
											listId,
											task.id,
											subTask.id,
											data
										)
									}
									currentElapsedTime={
										currentElapsedTimes[subTask.id] ||
										subTask.totalElapsedTime
									}
								/>
							))
						) : (
							<p className='no-subtasks'>하위 작업이 없습니다.</p>
						)}
					</div>
				</div>
			)}
		</div>
	);
}

// 목록 섹션 컴포넌트
function ListSection({
	list,
	onSubTaskAction,
	onCreateTask,
	onCreateSubTask,
	onUpdateList,
	onUpdateTask,
	onUpdateSubTask,
	currentElapsedTimes,
}: {
	list: TaskList;
	onSubTaskAction: (
		listId: string,
		taskId: string,
		subTaskId: string,
		action: 'START' | 'PAUSE' | 'RESUME' | 'DONE'
	) => void;
	onCreateTask: (
		listId: string,
		data: { title: string; description?: string }
	) => void;
	onCreateSubTask: (
		listId: string,
		taskId: string,
		data: { title: string; description?: string }
	) => void;
	onUpdateList: (
		listId: string,
		data: { title: string; description?: string }
	) => void;
	onUpdateTask: (
		listId: string,
		taskId: string,
		data: { title: string; description?: string }
	) => void;
	onUpdateSubTask: (
		listId: string,
		taskId: string,
		subTaskId: string,
		data: { title: string; description?: string }
	) => void;
	currentElapsedTimes: Record<string, number>;
}) {
	const [isExpanded, setIsExpanded] = useState(true);
	const [showCreateTask, setShowCreateTask] = useState(false);
	const [showEditList, setShowEditList] = useState(false);

	return (
		<div className='list-section'>
			<div
				className='list-header'
				onClick={() => setIsExpanded(!isExpanded)}
			>
				<div className='list-header-content'>
					<h1 className='list-title'>{list.title}</h1>
					<div className='list-meta'>
						<span className='list-count'>
							작업 {list.tasks.length}개
						</span>
						<button
							className='btn btn-small btn-secondary'
							onClick={(e) => {
								e.stopPropagation();
								setShowEditList(!showEditList);
							}}
						>
							수정
						</button>
						<span className='expand-icon'>
							{isExpanded ? '▼' : '▶'}
						</span>
					</div>
				</div>
				{list.description && (
					<p className='list-description'>{list.description}</p>
				)}
			</div>

			{isExpanded && (
				<div className='list-content'>
					{showEditList && (
						<div className='create-form-container'>
							<CreateForm
								type='list'
								initialData={{
									title: list.title,
									description: list.description,
								}}
								onSubmit={(data) => {
									onUpdateList(list.id, data);
									setShowEditList(false);
								}}
								onCancel={() => setShowEditList(false)}
							/>
						</div>
					)}
					<div className='list-actions'>
						<button
							className='btn btn-primary'
							onClick={() => setShowCreateTask(!showCreateTask)}
						>
							{showCreateTask ? '취소' : '+ 작업 추가'}
						</button>
					</div>
					{showCreateTask && (
						<div className='create-form-container'>
							<CreateForm
								type='task'
								onSubmit={(data) => {
									onCreateTask(list.id, data);
									setShowCreateTask(false);
								}}
								onCancel={() => setShowCreateTask(false)}
							/>
						</div>
					)}
					<div className='tasks-container'>
						{list.tasks.length > 0 ? (
							list.tasks.map((task) => (
								<TaskCard
									key={task.id}
									task={task}
									listId={list.id}
									onSubTaskAction={onSubTaskAction}
									onCreateSubTask={onCreateSubTask}
									onUpdateTask={onUpdateTask}
									onUpdateSubTask={onUpdateSubTask}
									currentElapsedTimes={currentElapsedTimes}
								/>
							))
						) : (
							<div className='empty-state'>
								<p>
									작업이 없습니다. 새로운 작업을 추가해보세요.
								</p>
							</div>
						)}
					</div>
				</div>
			)}
		</div>
	);
}

// 메인 페이지 컴포넌트
function MainPage({
	lists,
	setLists,
	currentElapsedTimes,
	setCurrentElapsedTimes,
	getRunningSubTasks,
	handleCreateList,
	handleCreateTask,
	handleCreateSubTask,
	handleSubTaskAction,
	handleUpdateList,
	handleUpdateTask,
	handleUpdateSubTask,
}: {
	lists: TaskList[];
	setLists: React.Dispatch<React.SetStateAction<TaskList[]>>;
	currentElapsedTimes: Record<string, number>;
	setCurrentElapsedTimes: React.Dispatch<
		React.SetStateAction<Record<string, number>>
	>;
	getRunningSubTasks: () => Array<{
		listId: string;
		taskId: string;
		subTaskId: string;
		subTask: SubTask;
	}>;
	handleCreateList: (data: { title: string; description?: string }) => void;
	handleCreateTask: (
		listId: string,
		data: { title: string; description?: string }
	) => void;
	handleCreateSubTask: (
		listId: string,
		taskId: string,
		data: { title: string; description?: string }
	) => void;
	handleSubTaskAction: (
		listId: string,
		taskId: string,
		subTaskId: string,
		action: 'START' | 'PAUSE' | 'RESUME' | 'DONE'
	) => void;
	handleUpdateList: (
		listId: string,
		data: { title: string; description?: string }
	) => void;
	handleUpdateTask: (
		listId: string,
		taskId: string,
		data: { title: string; description?: string }
	) => void;
	handleUpdateSubTask: (
		listId: string,
		taskId: string,
		subTaskId: string,
		data: { title: string; description?: string }
	) => void;
}) {
	const [showCreateList, setShowCreateList] = useState(false);

	// 목록 생성 핸들러
	const onHandleCreateList = useCallback(
		(data: { title: string; description?: string }) => {
			handleCreateList(data);
			setShowCreateList(false);
		},
		[handleCreateList]
	);

	// 하위 Task 액션 처리
	const onHandleSubTaskAction = useCallback(
		(
			listId: string,
			taskId: string,
			subTaskId: string,
			action: 'START' | 'PAUSE' | 'RESUME' | 'DONE'
		) => {
			handleSubTaskAction(listId, taskId, subTaskId, action);
			// 현재 경과 시간 초기화 (PAUSE 또는 DONE 시)
			if (action === 'PAUSE' || action === 'DONE') {
				setCurrentElapsedTimes((prev) => {
					const updated = { ...prev };
					delete updated[subTaskId];
					return updated;
				});
			}
		},
		[handleSubTaskAction, setCurrentElapsedTimes]
	);

	return (
		<div className='app-container'>
			<header className='app-header'>
				<h1>작업 관리</h1>
				<p className='app-subtitle'>
					목록별 작업과 하위 작업을 관리하고 시간을 추적하세요
				</p>
				<div className='header-actions'>
					<button
						className='btn btn-primary btn-large'
						onClick={() => setShowCreateList(!showCreateList)}
					>
						{showCreateList ? '취소' : '+ 목록 추가'}
					</button>
				</div>
				{showCreateList && (
					<div className='create-form-container'>
						<CreateForm
							type='list'
							onSubmit={onHandleCreateList}
							onCancel={() => setShowCreateList(false)}
						/>
					</div>
				)}
			</header>

			<main className='lists-container'>
				{lists.length > 0 ? (
					lists.map((list) => (
						<ListSection
							key={list.id}
							list={list}
							onSubTaskAction={onHandleSubTaskAction}
							onCreateTask={handleCreateTask}
							onCreateSubTask={handleCreateSubTask}
							onUpdateList={handleUpdateList}
							onUpdateTask={handleUpdateTask}
							onUpdateSubTask={handleUpdateSubTask}
							currentElapsedTimes={currentElapsedTimes}
						/>
					))
				) : (
					<div className='empty-state'>
						<p>목록이 없습니다. 새로운 목록을 추가해보세요.</p>
					</div>
				)}
			</main>
		</div>
	);
}

// 메인 App 컴포넌트 (페이지 라우팅)
function App() {
	const [lists, setLists] = useState<TaskList[]>([]);
	const [currentElapsedTimes, setCurrentElapsedTimes] = useState<
		Record<string, number>
	>({});
	const [currentPage, setCurrentPage] = useState<
		'main' | 'history' | 'gantt'
	>('main');
	const [isLoading, setIsLoading] = useState(true);

	// 최신 lists 상태를 참조하기 위한 ref
	const listsRef = useRef<TaskList[]>([]);
	useEffect(() => {
		listsRef.current = lists;
	}, [lists]);

	// 초기 데이터 로드
	useEffect(() => {
		const loadData = async () => {
			try {
				const loadedLists = await loadTaskLists();
				setLists(loadedLists);
			} catch (error) {
				console.error('데이터 로드 실패:', error);
			} finally {
				setIsLoading(false);
			}
		};
		loadData();
	}, []);

	// 실행 중인 작업들을 자동으로 PAUSED로 변경하는 함수
	const pauseAllRunningTasks = useCallback(
		(currentLists: TaskList[]): TaskList[] => {
			const now = Date.now();
			return currentLists.map((list) => ({
				...list,
				tasks: list.tasks.map((task) => ({
					...task,
					subTasks: task.subTasks.map((subTask) => {
						if (
							subTask.status === 'RUNNING' &&
							subTask.lastStartTime
						) {
							const elapsed = now - subTask.lastStartTime;
							return {
								...subTask,
								status: 'PAUSED' as SubTaskStatus,
								totalElapsedTime:
									subTask.totalElapsedTime + elapsed,
								lastStartTime: undefined,
								logs: [
									...subTask.logs,
									{
										taskId: subTask.id,
										type: 'PAUSE' as LogEventType,
										timestamp: now,
										reason: 'AUTO' as const,
									},
								],
							};
						}
						return subTask;
					}),
					updatedAt: new Date().toISOString(),
				})),
				updatedAt: new Date().toISOString(),
			}));
		},
		[]
	);

	// lists가 변경될 때마다 파일에 저장 (초기 로드 후에만)
	useEffect(() => {
		if (!isLoading) {
			saveTaskLists(lists).catch((error) => {
				console.error('데이터 저장 실패:', error);
				// 저장 실패 시 사용자에게 알림 (콘솔에만 표시)
			});
		}
	}, [lists, isLoading]);

	// 앱 종료 시 실행 중인 작업들을 PAUSED로 변경하고 저장
	useEffect(() => {
		const handleBeforeUnload = async () => {
			// 최신 lists 상태 사용
			const currentLists = listsRef.current;
			const runningTasks = currentLists.flatMap((list) =>
				list.tasks.flatMap((task) =>
					task.subTasks.filter(
						(subTask) => subTask.status === 'RUNNING'
					)
				)
			);

			if (runningTasks.length > 0) {
				// 실행 중인 작업이 있으면 PAUSED로 변경
				const pausedLists = pauseAllRunningTasks(currentLists);
				try {
					await saveTaskLists(pausedLists);
					console.log(
						`앱 종료 시 ${runningTasks.length}개의 실행 중인 작업을 PAUSED로 변경하고 저장했습니다.`
					);
				} catch (error) {
					console.error('앱 종료 시 데이터 저장 실패:', error);
				}
			}
		};

		// 브라우저 beforeunload 이벤트
		window.addEventListener('beforeunload', handleBeforeUnload);

		// Tauri window close 이벤트
		const setupTauriCloseHandler = async () => {
			try {
				const appWindow = getCurrentWindow();
				appWindow.onCloseRequested(async () => {
					// 비동기 작업을 위해 창 닫기 지연
					await handleBeforeUnload();
					// 이벤트를 처리한 후 창이 닫히도록 함 (preventDefault 호출 안 함)
				});
			} catch (error) {
				// Tauri API가 사용 불가능한 경우 (개발 모드 등) 무시
				console.log(
					'Tauri window close handler 설정 실패 (개발 모드일 수 있음):',
					error
				);
			}
		};
		setupTauriCloseHandler();

		return () => {
			window.removeEventListener('beforeunload', handleBeforeUnload);
		};
	}, [pauseAllRunningTasks]);

	// 현재 실행 중인 모든 하위 Task 찾기
	const getRunningSubTasks = useCallback(() => {
		const running: {
			listId: string;
			taskId: string;
			subTaskId: string;
			subTask: SubTask;
		}[] = [];
		lists.forEach((list) => {
			list.tasks.forEach((task) => {
				task.subTasks.forEach((subTask) => {
					if (subTask.status === 'RUNNING') {
						running.push({
							listId: list.id,
							taskId: task.id,
							subTaskId: subTask.id,
							subTask,
						});
					}
				});
			});
		});
		return running;
	}, [lists]);

	// 시간 업데이트 (1초마다)
	useEffect(() => {
		const interval = setInterval(() => {
			const running = getRunningSubTasks();
			const updates: Record<string, number> = {};

			running.forEach(({ subTask }) => {
				if (subTask.lastStartTime) {
					const elapsed = Date.now() - subTask.lastStartTime;
					updates[subTask.id] = subTask.totalElapsedTime + elapsed;
				}
			});

			if (Object.keys(updates).length > 0) {
				setCurrentElapsedTimes(updates);
			}
		}, 1000);

		return () => clearInterval(interval);
	}, [getRunningSubTasks, setCurrentElapsedTimes]);

	// 목록 생성
	const handleCreateList = useCallback(
		async (data: { title: string; description?: string }) => {
			const newList: TaskList = {
				id: `list-${Date.now()}`,
				title: data.title,
				description: data.description,
				tasks: [],
				createdAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			};
			const updatedLists = [...lists, newList];
			setLists(updatedLists);
			await saveTaskLists(updatedLists);
		},
		[lists]
	);

	// 작업 생성
	const handleCreateTask = useCallback(
		async (
			listId: string,
			data: { title: string; description?: string }
		) => {
			const newTask: ParentTask = {
				id: `task-${Date.now()}`,
				title: data.title,
				description: data.description,
				status: 'PLANNED',
				subTasks: [],
				statusLogs: [{ status: 'PLANNED', timestamp: Date.now() }],
				createdAt: new Date().toISOString(),
				updatedAt: new Date().toISOString(),
			};
			const updatedLists = lists.map((list) =>
				list.id === listId
					? {
							...list,
							tasks: [...list.tasks, newTask],
							updatedAt: new Date().toISOString(),
					  }
					: list
			);
			setLists(updatedLists);
			await saveTaskLists(updatedLists);
		},
		[lists]
	);

	// 하위 작업 생성
	const handleCreateSubTask = useCallback(
		async (
			listId: string,
			taskId: string,
			data: { title: string; description?: string }
		) => {
			const newSubTask: SubTask = {
				id: `subtask-${Date.now()}`,
				title: data.title,
				description: data.description,
				status: 'PLANNED',
				totalElapsedTime: 0,
				logs: [],
			};
			const updatedLists = lists.map((list) =>
				list.id === listId
					? {
							...list,
							tasks: list.tasks.map((task) =>
								task.id === taskId
									? {
											...task,
											subTasks: [
												...task.subTasks,
												newSubTask,
											],
											updatedAt: new Date().toISOString(),
									  }
									: task
							),
							updatedAt: new Date().toISOString(),
					  }
					: list
			);
			setLists(updatedLists);
			await saveTaskLists(updatedLists);
		},
		[lists]
	);

	// 목록 수정
	const handleUpdateList = useCallback(
		async (
			listId: string,
			data: { title: string; description?: string }
		) => {
			const updatedLists = lists.map((list) =>
				list.id === listId
					? {
							...list,
							title: data.title,
							description: data.description,
							updatedAt: new Date().toISOString(),
					  }
					: list
			);
			setLists(updatedLists);
			await saveTaskLists(updatedLists);
		},
		[lists]
	);

	// 작업 수정
	const handleUpdateTask = useCallback(
		async (
			listId: string,
			taskId: string,
			data: { title: string; description?: string }
		) => {
			const updatedLists = lists.map((list) =>
				list.id === listId
					? {
							...list,
							tasks: list.tasks.map((task) =>
								task.id === taskId
									? {
											...task,
											title: data.title,
											description: data.description,
											updatedAt: new Date().toISOString(),
									  }
									: task
							),
							updatedAt: new Date().toISOString(),
					  }
					: list
			);
			setLists(updatedLists);
			await saveTaskLists(updatedLists);
		},
		[lists]
	);

	// 하위 작업 수정
	const handleUpdateSubTask = useCallback(
		async (
			listId: string,
			taskId: string,
			subTaskId: string,
			data: { title: string; description?: string }
		) => {
			const updatedLists = lists.map((list) =>
				list.id === listId
					? {
							...list,
							tasks: list.tasks.map((task) =>
								task.id === taskId
									? {
											...task,
											subTasks: task.subTasks.map(
												(subTask) =>
													subTask.id === subTaskId
														? {
																...subTask,
																title: data.title,
																description:
																	data.description,
														  }
														: subTask
											),
											updatedAt: new Date().toISOString(),
									  }
									: task
							),
							updatedAt: new Date().toISOString(),
					  }
					: list
			);
			setLists(updatedLists);
			await saveTaskLists(updatedLists);
		},
		[lists]
	);

	// 하위 Task 액션 처리
	const handleSubTaskAction = useCallback(
		async (
			listId: string,
			taskId: string,
			subTaskId: string,
			action: 'START' | 'PAUSE' | 'RESUME' | 'DONE'
		) => {
			const updatedLists = lists.map((list: TaskList) => {
				if (list.id !== listId) return list;

				return {
					...list,
					tasks: list.tasks.map((task: ParentTask) => {
						if (task.id !== taskId) return task;

						const updatedSubTasks = task.subTasks.map(
							(subTask: SubTask) => {
								if (subTask.id !== subTaskId) {
									// 자동 중지 규칙: 다른 Task가 START되면 기존 RUNNING Task는 PAUSED
									if (
										action === 'START' &&
										subTask.status === 'RUNNING'
									) {
										const now = Date.now();
										const elapsed = subTask.lastStartTime
											? now - subTask.lastStartTime
											: 0;
										return {
											...subTask,
											status: 'PAUSED' as SubTaskStatus,
											totalElapsedTime:
												subTask.totalElapsedTime +
												elapsed,
											lastStartTime: undefined,
											logs: [
												...subTask.logs,
												{
													taskId: subTask.id,
													type: 'PAUSE' as LogEventType,
													timestamp: now,
													reason: 'AUTO' as const,
												},
											],
										};
									}
									return subTask;
								}

								// 현재 Task 처리
								const now = Date.now();
								let newStatus: SubTaskStatus = subTask.status;
								let newTotalElapsedTime =
									subTask.totalElapsedTime;
								let newLastStartTime = subTask.lastStartTime;
								const newLogs = [...subTask.logs];

								switch (action) {
									case 'START':
										newStatus = 'RUNNING';
										newLastStartTime = now;
										newLogs.push({
											taskId: subTask.id,
											type: 'START',
											timestamp: now,
											reason: 'USER',
										});
										break;

									case 'PAUSE':
										if (
											subTask.status === 'RUNNING' &&
											subTask.lastStartTime
										) {
											newStatus = 'PAUSED';
											const elapsed =
												now - subTask.lastStartTime;
											newTotalElapsedTime =
												subTask.totalElapsedTime +
												elapsed;
											newLastStartTime = undefined;
											newLogs.push({
												taskId: subTask.id,
												type: 'PAUSE',
												timestamp: now,
												reason: 'USER',
											});
										}
										break;

									case 'RESUME':
										if (subTask.status === 'PAUSED') {
											newStatus = 'RUNNING';
											newLastStartTime = now;
											newLogs.push({
												taskId: subTask.id,
												type: 'RESUME',
												timestamp: now,
												reason: 'USER',
											});
										}
										break;

									case 'DONE':
										if (
											subTask.status === 'RUNNING' &&
											subTask.lastStartTime
										) {
											const elapsed =
												now - subTask.lastStartTime;
											newTotalElapsedTime =
												subTask.totalElapsedTime +
												elapsed;
											newLastStartTime = undefined;
										}
										newStatus = 'DONE';
										newLogs.push({
											taskId: subTask.id,
											type: 'DONE',
											timestamp: now,
											reason: 'USER',
										});
										break;
								}

								return {
									...subTask,
									status: newStatus,
									totalElapsedTime: newTotalElapsedTime,
									lastStartTime: newLastStartTime,
									logs: newLogs,
								};
							}
						);

						// 상위 Task 상태 업데이트
						const hasRunning = updatedSubTasks.some(
							(st: SubTask) => st.status === 'RUNNING'
						);
						const allDone = updatedSubTasks.every(
							(st: SubTask) => st.status === 'DONE'
						);
						const hasInProgress = updatedSubTasks.some(
							(st: SubTask) =>
								st.status === 'RUNNING' ||
								st.status === 'PAUSED' ||
								st.status === 'DONE'
						);

						let newParentStatus = task.status;
						if (allDone && task.status !== 'DONE') {
							newParentStatus = 'DONE';
						} else if (hasRunning && task.status === 'PLANNED') {
							newParentStatus = 'IN_PROGRESS';
						} else if (hasInProgress && task.status === 'PLANNED') {
							newParentStatus = 'IN_PROGRESS';
						}

						return {
							...task,
							status: newParentStatus,
							subTasks: updatedSubTasks,
							updatedAt: new Date().toISOString(),
							...(newParentStatus === 'IN_PROGRESS' &&
							!task.startDate
								? {
										startDate: new Date()
											.toISOString()
											.split('T')[0],
								  }
								: {}),
							...(newParentStatus === 'DONE' && !task.endDate
								? {
										endDate: new Date()
											.toISOString()
											.split('T')[0],
								  }
								: {}),
							statusLogs:
								newParentStatus !== task.status
									? [
											...task.statusLogs,
											{
												status: newParentStatus,
												timestamp: Date.now(),
											},
									  ]
									: task.statusLogs,
						};
					}),
					updatedAt: new Date().toISOString(),
				};
			});
			setLists(updatedLists);
			await saveTaskLists(updatedLists);
		},
		[lists]
	);

	if (isLoading) {
		return (
			<div className='app-container'>
				<div className='loading-state'>
					<p>데이터를 불러오는 중...</p>
				</div>
			</div>
		);
	}

	if (currentPage === 'history') {
		return (
			<HistoryPage lists={lists} onBack={() => setCurrentPage('main')} />
		);
	}

	if (currentPage === 'gantt') {
		return (
			<GanttPage lists={lists} onBack={() => setCurrentPage('main')} />
		);
	}

	return (
		<>
			<MainPage
				lists={lists}
				setLists={setLists}
				currentElapsedTimes={currentElapsedTimes}
				setCurrentElapsedTimes={setCurrentElapsedTimes}
				getRunningSubTasks={getRunningSubTasks}
				handleCreateList={handleCreateList}
				handleCreateTask={handleCreateTask}
				handleCreateSubTask={handleCreateSubTask}
				handleSubTaskAction={handleSubTaskAction}
				handleUpdateList={handleUpdateList}
				handleUpdateTask={handleUpdateTask}
				handleUpdateSubTask={handleUpdateSubTask}
			/>
			<div className='page-navigation'>
				<button
					className='btn btn-secondary'
					onClick={() => setCurrentPage('history')}
				>
					칸반보드
				</button>
				<button
					className='btn btn-secondary'
					onClick={() => setCurrentPage('gantt')}
				>
					간트 차트
				</button>
			</div>
		</>
	);
}

export default App;
