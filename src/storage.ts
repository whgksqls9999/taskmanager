import { TaskList } from './types';
import {
	readTextFile,
	writeTextFile,
	exists,
	mkdir,
	BaseDirectory,
} from '@tauri-apps/plugin-fs';

const DATA_DIR = 'data';
const DATA_FILE_NAME = 'data/task-data.json';

// 데이터 디렉토리 초기화 (없으면 생성)
async function ensureDataDirectory(): Promise<void> {
	try {
		const dirExists = await exists(DATA_DIR, {
			baseDir: BaseDirectory.App,
		});
		if (!dirExists) {
			await mkdir(DATA_DIR, {
				baseDir: BaseDirectory.App,
				recursive: true,
			});
			console.log('데이터 디렉토리 생성됨:', DATA_DIR);
		}
	} catch (error) {
		console.error('데이터 디렉토리 생성 실패:', error);
		// 디렉토리 생성 실패해도 계속 진행 (이미 존재할 수 있음)
	}
}

// 데이터 로드
export async function loadTaskLists(): Promise<TaskList[]> {
	try {
		// 데이터 디렉토리 확인
		await ensureDataDirectory();

		// 파일이 존재하는지 확인
		const fileExists = await exists(DATA_FILE_NAME, {
			baseDir: BaseDirectory.App,
		});

		if (fileExists) {
			const content = await readTextFile(DATA_FILE_NAME, {
				baseDir: BaseDirectory.App,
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
		// 데이터 디렉토리 확인
		await ensureDataDirectory();

		const content = JSON.stringify(lists, null, 2);
		await writeTextFile(DATA_FILE_NAME, content, {
			baseDir: BaseDirectory.App,
			create: true,
		});
		console.log(
			`데이터 저장 성공: ${lists.length}개의 목록 저장됨 (경로: ${DATA_FILE_NAME})`
		);
	} catch (error) {
		console.error('데이터 저장 실패:', error);
		// 에러를 다시 throw하여 호출자가 처리할 수 있도록 함
		throw error;
	}
}
