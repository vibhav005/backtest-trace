import { processWorkerRequest, type WorkerResponse } from "./protocol";

interface LocalWorkerScope {
  addEventListener(type: "message", listener: (event: MessageEvent<unknown>) => void): void;
  postMessage(message: WorkerResponse): void;
}

const workerScope = globalThis as unknown as LocalWorkerScope;

workerScope.addEventListener("message", (event) => {
  processWorkerRequest(event.data, (message) => workerScope.postMessage(message));
});
