import { useState, useMemo } from 'react';
import { TaskList, SubTaskLog } from './types';
import { formatTime } from './utils';
import './App.css';

// 날짜 포맷팅
function formatDate(date: Date): string {
	return date.toLocaleDateString('ko-KR', {
		year: 'numeric',
		month: 'long',
		day: 'numeric',
	});
}

// 주 시작일 계산 (월요일 기준)
function getWeekStart(date: Date): Date {
	const d = new Date(date);
	const day = d.getDay();
	const diff = d.getDate() - day + (day === 0 ? -6 : 1); // 월요일로 조정
	return new Date(d.setDate(diff));
}

// 월 시작일 계산
function getMonthStart(date: Date): Date {
	return new Date(date.getFullYear(), date.getMonth(), 1);
}

// 간트 차트 아이템 타입
interface GanttItem {
	id: string;
	title: string;
	listTitle: string;
	taskTitle: string;
	status: 'PLANNED' | 'RUNNING' | 'PAUSED' | 'DONE';
	startTime: number;
	endTime: number;
	duration: number;
	segments: Array<{
		start: number;
		end: number;
		status: 'RUNNING' | 'PAUSED';
	}>;
}

type ViewMode = 'day' | 'week' | 'month';

interface GanttPageProps {
	lists: TaskList[];
	onBack: () => void;
}

export function GanttPage({ lists, onBack }: GanttPageProps) {
	const [viewMode, setViewMode] = useState<ViewMode>('day');
	const [currentDate, setCurrentDate] = useState(new Date());

	// 모든 하위 작업의 로그를 수집
	const allSubTasks = useMemo(() => {
		const subTasks: Array<{
			listId: string;
			listTitle: string;
			taskId: string;
			taskTitle: string;
			subTask: {
				id: string;
				title: string;
				status: string;
				logs: SubTaskLog[];
				totalElapsedTime: number;
			};
		}> = [];

		lists.forEach((list) => {
			list.tasks.forEach((task) => {
				task.subTasks.forEach((subTask) => {
					subTasks.push({
						listId: list.id,
						listTitle: list.title,
						taskId: task.id,
						taskTitle: task.title,
						subTask: {
							id: subTask.id,
							title: subTask.title,
							status: subTask.status,
							logs: subTask.logs,
							totalElapsedTime: subTask.totalElapsedTime,
						},
					});
				});
			});
		});

		return subTasks;
	}, [lists]);

	// 날짜 범위 계산
	const dateRange = useMemo(() => {
		let start: Date;
		let end: Date;

		if (viewMode === 'day') {
			start = new Date(currentDate);
			start.setHours(0, 0, 0, 0);
			end = new Date(currentDate);
			end.setHours(23, 59, 59, 999);
		} else if (viewMode === 'week') {
			start = getWeekStart(currentDate);
			start.setHours(0, 0, 0, 0);
			end = new Date(start);
			end.setDate(end.getDate() + 6);
			end.setHours(23, 59, 59, 999);
		} else {
			// month
			start = getMonthStart(currentDate);
			start.setHours(0, 0, 0, 0);
			end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
			end.setHours(23, 59, 59, 999);
		}

		return { start, end };
	}, [viewMode, currentDate]);

	// 간트 차트 데이터 생성
	const ganttData = useMemo(() => {
		const items: GanttItem[] = [];

		allSubTasks.forEach(({ listTitle, taskTitle, subTask }) => {
			// 해당 기간 내의 로그 필터링
			const periodLogs = subTask.logs.filter(
				(log) =>
					log.timestamp >= dateRange.start.getTime() &&
					log.timestamp <= dateRange.end.getTime()
			);

			// 로그가 없으면 제외
			if (periodLogs.length === 0) {
				return;
			}

			// 로그를 시간순으로 정렬
			const sortedLogs = [...periodLogs].sort(
				(a, b) => a.timestamp - b.timestamp
			);

			// 시작/종료 시간 및 세그먼트 계산
			let startTime = sortedLogs[0].timestamp;
			let endTime = sortedLogs[sortedLogs.length - 1].timestamp;
			const segments: Array<{
				start: number;
				end: number;
				status: 'RUNNING' | 'PAUSED';
			}> = [];

			let currentSegmentStart: number | null = null;
			let currentStatus: 'RUNNING' | 'PAUSED' = 'PAUSED';

			sortedLogs.forEach((log) => {
				if (log.type === 'START' || log.type === 'RESUME') {
					currentSegmentStart = log.timestamp;
					currentStatus = 'RUNNING';
				} else if (log.type === 'PAUSE' || log.type === 'DONE') {
					if (currentSegmentStart !== null) {
						segments.push({
							start: currentSegmentStart,
							end: log.timestamp,
							status: currentStatus,
						});
						currentSegmentStart = null;
					}
					if (log.type === 'PAUSE') {
						currentStatus = 'PAUSED';
					}
				}
			});

			// 마지막 세그먼트가 끝나지 않은 경우 (현재 RUNNING 상태)
			if (currentSegmentStart !== null && subTask.status === 'RUNNING') {
				segments.push({
					start: currentSegmentStart,
					end: Date.now(),
					status: 'RUNNING',
				});
				endTime = Date.now();
			}

			// 총 기간 계산
			const duration = segments.reduce(
				(sum, seg) => sum + (seg.end - seg.start),
				0
			);

			items.push({
				id: subTask.id,
				title: subTask.title,
				listTitle,
				taskTitle,
				status: subTask.status as GanttItem['status'],
				startTime,
				endTime,
				duration,
				segments,
			});
		});

		// 시작 시간 순으로 정렬
		return items.sort((a, b) => a.startTime - b.startTime);
	}, [allSubTasks, dateRange]);

	// 날짜 네비게이션
	const navigateDate = (direction: 'prev' | 'next') => {
		const newDate = new Date(currentDate);
		if (viewMode === 'day') {
			newDate.setDate(
				newDate.getDate() + (direction === 'next' ? 1 : -1)
			);
		} else if (viewMode === 'week') {
			newDate.setDate(
				newDate.getDate() + (direction === 'next' ? 7 : -7)
			);
		} else {
			newDate.setMonth(
				newDate.getMonth() + (direction === 'next' ? 1 : -1)
			);
		}
		setCurrentDate(newDate);
	};

	// 시간축 생성 (시간 단위)
	const timeAxis = useMemo(() => {
		const axis: Date[] = [];
		const start = new Date(dateRange.start);
		const end = new Date(dateRange.end);

		if (viewMode === 'day') {
			// 일별: 시간 단위
			for (let i = 0; i < 24; i++) {
				const time = new Date(start);
				time.setHours(i, 0, 0, 0);
				if (time <= end) {
					axis.push(time);
				}
			}
		} else if (viewMode === 'week') {
			// 주별: 일 단위
			for (let i = 0; i < 7; i++) {
				const time = new Date(start);
				time.setDate(time.getDate() + i);
				axis.push(time);
			}
		} else {
			// 월별: 일 단위
			const daysInMonth = end.getDate();
			for (let i = 0; i < daysInMonth; i++) {
				const time = new Date(start);
				time.setDate(time.getDate() + i);
				axis.push(time);
			}
		}

		return axis;
	}, [dateRange, viewMode]);

	// 시간을 픽셀 위치로 변환
	const timeToPosition = (timestamp: number): number => {
		const range = dateRange.end.getTime() - dateRange.start.getTime();
		const position = timestamp - dateRange.start.getTime();
		return (position / range) * 100;
	};

	// 시간을 픽셀 너비로 변환
	const timeToWidth = (duration: number): number => {
		const range = dateRange.end.getTime() - dateRange.start.getTime();
		return (duration / range) * 100;
	};

	const statusConfig = {
		PLANNED: { label: '예정', color: '#6b7280', bgColor: '#f3f4f6' },
		RUNNING: { label: '실행중', color: '#10b981', bgColor: '#d1fae5' },
		PAUSED: { label: '일시정지', color: '#f59e0b', bgColor: '#fef3c7' },
		DONE: { label: '완료', color: '#6366f1', bgColor: '#e0e7ff' },
	};

	const dateLabel =
		viewMode === 'day'
			? formatDate(currentDate)
			: viewMode === 'week'
			? `${formatDate(dateRange.start)} ~ ${formatDate(dateRange.end)}`
			: `${currentDate.getFullYear()}년 ${currentDate.getMonth() + 1}월`;

	return (
		<div className='gantt-page'>
			<header className='gantt-header'>
				<button className='btn btn-secondary' onClick={onBack}>
					← 메인으로
				</button>
				<h1>간트 차트</h1>
				<div className='view-controls'>
					<button
						className={`view-btn ${
							viewMode === 'day' ? 'active' : ''
						}`}
						onClick={() => setViewMode('day')}
					>
						일별
					</button>
					<button
						className={`view-btn ${
							viewMode === 'week' ? 'active' : ''
						}`}
						onClick={() => setViewMode('week')}
					>
						주별
					</button>
					<button
						className={`view-btn ${
							viewMode === 'month' ? 'active' : ''
						}`}
						onClick={() => setViewMode('month')}
					>
						월별
					</button>
				</div>
				<div className='date-navigation'>
					<button
						className='nav-btn'
						onClick={() => navigateDate('prev')}
					>
						←
					</button>
					<span className='date-label'>{dateLabel}</span>
					<button
						className='nav-btn'
						onClick={() => navigateDate('next')}
					>
						→
					</button>
					<button
						className='nav-btn'
						onClick={() => setCurrentDate(new Date())}
					>
						오늘
					</button>
				</div>
			</header>

			<main className='gantt-container'>
				<div className='gantt-wrapper'>
					{/* 작업 목록 영역 */}
					<div className='gantt-task-list'>
						<div className='gantt-task-list-header'>
							<span>작업</span>
						</div>
						<div className='gantt-task-list-content'>
							{ganttData.length > 0 ? (
								ganttData.map((item) => (
									<div
										key={item.id}
										className='gantt-task-row'
									>
										<div className='gantt-task-info'>
											<div className='gantt-task-title'>
												{item.title}
											</div>
											<div className='gantt-task-path'>
												{item.listTitle} /{' '}
												{item.taskTitle}
											</div>
											<div className='gantt-task-meta'>
												<span
													className='gantt-task-status'
													style={{
														backgroundColor:
															statusConfig[
																item.status
															].bgColor,
														color: statusConfig[
															item.status
														].color,
													}}
												>
													{
														statusConfig[
															item.status
														].label
													}
												</span>
												<span className='gantt-task-duration'>
													{formatTime(item.duration)}
												</span>
											</div>
										</div>
									</div>
								))
							) : (
								<div className='gantt-empty'>
									표시할 작업이 없습니다
								</div>
							)}
						</div>
					</div>

					{/* 타임라인 영역 */}
					<div className='gantt-timeline'>
						{/* 시간축 헤더 */}
						<div className='gantt-timeline-header'>
							{timeAxis.map((time, idx) => (
								<div key={idx} className='gantt-time-cell'>
									{viewMode === 'day'
										? `${time.getHours()}시`
										: viewMode === 'week'
										? `${
												time.getMonth() + 1
										  }/${time.getDate()}`
										: `${time.getDate()}일`}
								</div>
							))}
						</div>

						{/* 타임라인 바 */}
						<div className='gantt-timeline-content'>
							{ganttData.length > 0 ? (
								ganttData.map((item) => (
									<div
										key={item.id}
										className='gantt-timeline-row'
									>
										{item.segments.length > 0 ? (
											item.segments.map(
												(segment, segIdx) => {
													const left = timeToPosition(
														segment.start
													);
													const width = timeToWidth(
														segment.end -
															segment.start
													);
													const config =
														statusConfig[
															segment.status as keyof typeof statusConfig
														];

													return (
														<div
															key={segIdx}
															className='gantt-bar'
															style={{
																left: `${left}%`,
																width: `${width}%`,
																backgroundColor:
																	config.bgColor,
																borderColor:
																	config.color,
																borderLeft: `3px solid ${config.color}`,
															}}
															title={`${new Date(
																segment.start
															).toLocaleString(
																'ko-KR'
															)} ~ ${new Date(
																segment.end
															).toLocaleString(
																'ko-KR'
															)}`}
														>
															<span className='gantt-bar-label'>
																{formatTime(
																	segment.end -
																		segment.start
																)}
															</span>
														</div>
													);
												}
											)
										) : (
											<div className='gantt-empty-bar'>
												활동 없음
											</div>
										)}
									</div>
								))
							) : (
								<div className='gantt-empty'>
									표시할 작업이 없습니다
								</div>
							)}
						</div>
					</div>
				</div>
			</main>
		</div>
	);
}
