import { useState, useMemo } from "react";
import { TaskList, SubTaskLog } from "./types";
import { formatTime } from "./utils";
import "./App.css";

// 날짜 포맷팅
function formatDate(date: Date): string {
  return date.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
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

// 칸반보드 아이템 타입
interface KanbanItem {
  id: string;
  title: string;
  listTitle: string;
  taskTitle: string;
  status: "PLANNED" | "RUNNING" | "PAUSED" | "DONE";
  startTime?: number;
  endTime?: number;
  duration: number;
  logs: SubTaskLog[];
}

type ViewMode = "day" | "week" | "month";

interface HistoryPageProps {
  lists: TaskList[];
  onBack: () => void;
}

export function HistoryPage({ lists, onBack }: HistoryPageProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("day");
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

    if (viewMode === "day") {
      start = new Date(currentDate);
      start.setHours(0, 0, 0, 0);
      end = new Date(currentDate);
      end.setHours(23, 59, 59, 999);
    } else if (viewMode === "week") {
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

  // 칸반보드 데이터 생성
  const kanbanData = useMemo(() => {
    const items: KanbanItem[] = [];

    allSubTasks.forEach(({ listTitle, taskTitle, subTask }) => {
      // 해당 기간 내의 로그 필터링
      const periodLogs = subTask.logs.filter(
        (log) => log.timestamp >= dateRange.start.getTime() && log.timestamp <= dateRange.end.getTime()
      );

      if (periodLogs.length === 0 && viewMode === "day") {
        // 일별 보기에서는 해당 날짜에 활동이 없으면 제외
        return;
      }

      // 상태별로 그룹화
      const statusGroups: Record<string, SubTaskLog[]> = {
        PLANNED: [],
        RUNNING: [],
        PAUSED: [],
        DONE: [],
      };

      let currentStatus = subTask.status;
      let startTime: number | undefined;
      let totalDuration = 0;

      // 로그를 시간순으로 정렬
      const sortedLogs = [...periodLogs].sort((a, b) => a.timestamp - b.timestamp);

      sortedLogs.forEach((log, idx) => {
        if (log.type === "START") {
          currentStatus = "RUNNING";
          startTime = log.timestamp;
        } else if (log.type === "PAUSE" || log.type === "RESUME") {
          if (log.type === "PAUSE" && startTime) {
            totalDuration += log.timestamp - startTime;
            startTime = undefined;
          } else if (log.type === "RESUME") {
            startTime = log.timestamp;
          }
          currentStatus = log.type === "PAUSE" ? "PAUSED" : "RUNNING";
        } else if (log.type === "DONE") {
          if (startTime) {
            totalDuration += log.timestamp - startTime;
            startTime = undefined;
          }
          currentStatus = "DONE";
        }
      });

      // 기간 내에 활동이 있거나 현재 상태가 있는 경우만 추가
      if (sortedLogs.length > 0 || (viewMode !== "day" && subTask.totalElapsedTime > 0)) {
        items.push({
          id: subTask.id,
          title: subTask.title,
          listTitle,
          taskTitle,
          status: currentStatus as KanbanItem["status"],
          startTime: sortedLogs[0]?.timestamp,
          endTime: sortedLogs[sortedLogs.length - 1]?.timestamp,
          duration: totalDuration || subTask.totalElapsedTime,
          logs: sortedLogs,
        });
      }
    });

    // 상태별로 그룹화
    const grouped: Record<string, KanbanItem[]> = {
      PLANNED: [],
      RUNNING: [],
      PAUSED: [],
      DONE: [],
    };

    items.forEach((item) => {
      grouped[item.status].push(item);
    });

    return grouped;
  }, [allSubTasks, dateRange, viewMode]);

  // 날짜 네비게이션
  const navigateDate = (direction: "prev" | "next") => {
    const newDate = new Date(currentDate);
    if (viewMode === "day") {
      newDate.setDate(newDate.getDate() + (direction === "next" ? 1 : -1));
    } else if (viewMode === "week") {
      newDate.setDate(newDate.getDate() + (direction === "next" ? 7 : -7));
    } else {
      newDate.setMonth(newDate.getMonth() + (direction === "next" ? 1 : -1));
    }
    setCurrentDate(newDate);
  };

  const statusConfig = {
    PLANNED: { label: "예정", color: "#6b7280", bgColor: "#f3f4f6" },
    RUNNING: { label: "실행중", color: "#10b981", bgColor: "#d1fae5" },
    PAUSED: { label: "일시정지", color: "#f59e0b", bgColor: "#fef3c7" },
    DONE: { label: "완료", color: "#6366f1", bgColor: "#e0e7ff" },
  };

  const dateLabel =
    viewMode === "day"
      ? formatDate(currentDate)
      : viewMode === "week"
      ? `${formatDate(dateRange.start)} ~ ${formatDate(dateRange.end)}`
      : `${currentDate.getFullYear()}년 ${currentDate.getMonth() + 1}월`;

  return (
    <div className="history-page">
      <header className="history-header">
        <button className="btn btn-secondary" onClick={onBack}>
          ← 메인으로
        </button>
        <h1>작업 기록</h1>
        <div className="view-controls">
          <button
            className={`view-btn ${viewMode === "day" ? "active" : ""}`}
            onClick={() => setViewMode("day")}
          >
            일별
          </button>
          <button
            className={`view-btn ${viewMode === "week" ? "active" : ""}`}
            onClick={() => setViewMode("week")}
          >
            주별
          </button>
          <button
            className={`view-btn ${viewMode === "month" ? "active" : ""}`}
            onClick={() => setViewMode("month")}
          >
            월별
          </button>
        </div>
        <div className="date-navigation">
          <button className="nav-btn" onClick={() => navigateDate("prev")}>
            ←
          </button>
          <span className="date-label">{dateLabel}</span>
          <button className="nav-btn" onClick={() => navigateDate("next")}>
            →
          </button>
          <button className="nav-btn" onClick={() => setCurrentDate(new Date())}>
            오늘
          </button>
        </div>
      </header>

      <main className="kanban-board">
        {Object.entries(statusConfig).map(([status, config]) => {
          const items = kanbanData[status as keyof typeof kanbanData] || [];
          return (
            <div key={status} className="kanban-column">
              <div className="kanban-column-header" style={{ backgroundColor: config.bgColor, color: config.color }}>
                <h2>{config.label}</h2>
                <span className="item-count">{items.length}개</span>
              </div>
              <div className="kanban-column-content">
                {items.length > 0 ? (
                  items.map((item) => (
                    <div key={item.id} className="kanban-item">
                      <div className="kanban-item-header">
                        <h3>{item.title}</h3>
                        <span className="kanban-item-status" style={{ backgroundColor: config.bgColor, color: config.color }}>
                          {config.label}
                        </span>
                      </div>
                      <div className="kanban-item-meta">
                        <span className="kanban-item-path">
                          {item.listTitle} / {item.taskTitle}
                        </span>
                        <span className="kanban-item-time">{formatTime(item.duration)}</span>
                      </div>
                      {item.startTime && (
                        <div className="kanban-item-dates">
                          <span>시작: {new Date(item.startTime).toLocaleString("ko-KR")}</span>
                          {item.endTime && (
                            <span>종료: {new Date(item.endTime).toLocaleString("ko-KR")}</span>
                          )}
                        </div>
                      )}
                      {item.logs.length > 0 && (
                        <details className="kanban-item-logs">
                          <summary>로그 보기 ({item.logs.length}개)</summary>
                          <ul>
                            {item.logs.map((log, idx) => (
                              <li key={idx}>
                                {log.type} - {new Date(log.timestamp).toLocaleString("ko-KR")}
                                {log.reason && ` (${log.reason === "USER" ? "수동" : "자동"})`}
                              </li>
                            ))}
                          </ul>
                        </details>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="kanban-empty">항목이 없습니다</div>
                )}
              </div>
            </div>
          );
        })}
      </main>
    </div>
  );
}

