import { TaskList } from './types';
import {
	readTextFile,
	writeTextFile,
	exists,
	BaseDirectory,
} from '@tauri-apps/plugin-fs';

const DATA_FILE_NAME = 'task-data.json';

// 데이터 로드
export async function loadTaskLists(): Promise<TaskList[]> {
	try {
		// 파일이 존재하는지 확인
		const fileExists = await exists(DATA_FILE_NAME, {
			baseDir: BaseDirectory.AppData,
		});

		if (fileExists) {
			const content = await readTextFile(DATA_FILE_NAME, {
				baseDir: BaseDirectory.AppData,
			});
			if (content.trim()) {
				return JSON.parse(content) as TaskList[];
			}
		}

		// 파일이 없거나 비어있으면 빈 배열 반환
		return [];
	} catch (error) {
		console.error('데이터 로드 실패:', error);
		// 에러 발생 시 빈 배열 반환
		return [];
	}
}

// 데이터 저장
export async function saveTaskLists(lists: TaskList[]): Promise<void> {
	try {
		const content = JSON.stringify(lists, null, 2);
		await writeTextFile(DATA_FILE_NAME, content, {
			baseDir: BaseDirectory.AppData,
			create: true,
		});
	} catch (error) {
		console.error('데이터 저장 실패:', error);
		throw error;
	}
}
