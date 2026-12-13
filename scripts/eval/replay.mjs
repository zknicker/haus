import { Database } from 'bun:sqlite';
import path from 'node:path';
import { Worker, workerData, parentPort } from 'node:worker_threads';

if (workerData?.delivery) {
    const db = new Database(workerData.file);
    db.run('PRAGMA busy_timeout=3000');
    const write = db.query(workerData.statement);
    parentPort.postMessage('ready', []);
    parentPort.once('message', () => {
        write.run('harbor', 'retry', workerData.revision, workerData.revision * 10);
        db.close();
        parentPort.postMessage('done', []);
    });
}

export async function raceDeliveries(dir, schema, statement) {
    const file = path.join(dir, crypto.randomUUID() + '.sqlite');
    using db = new Database(file);
    db.run(schema);
    const writers = [1, 2].map(
        (revision) =>
            new Worker(import.meta.filename, {
                workerData: { delivery: true, revision, statement, file },
            })
    );
    try {
        await Promise.all(writers.map((worker) => signal(worker, 'ready')));
        const finished = Promise.all(writers.map((worker) => signal(worker, 'done')));
        for (const writer of writers) {
            writer.postMessage('start', []);
        }
        await finished;
        const rows = db.query('SELECT revision,total FROM orders').values();
        return rows.length === 1 && rows[0][0] === 2 && rows[0][1] === 20;
    } finally {
        await Promise.all(writers.map((worker) => worker.terminate()));
    }
}
function signal(worker, expected) {
    return new Promise((resolve, reject) => {
        worker.once('error', reject);
        worker.once('message', (value) => {
            worker.off('error', reject);
            if (value === expected) {
                resolve();
            } else {
                reject(new Error('Unexpected replay result'));
            }
        });
    });
}
