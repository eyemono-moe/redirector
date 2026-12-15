import type { VerifiedQArt } from "./generate";
import type { QArtErrorCode, QArtRequest } from "./types";

export interface WorkerRequest {
	id: number;
	request: QArtRequest;
}

export type WorkerResponse =
	| { id: number; ok: true; value: VerifiedQArt }
	| { id: number; ok: false; code: QArtErrorCode; message: string };
