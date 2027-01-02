/** What ZSH asks the running server itself (all workers). The server sets it at start; scripts and tests have none. */
import type { BarisLog } from "../../../server/log.js";
import type { ringkasDari } from "../../../server/metrik.js";
import type { Online } from "../../../server/zsh-jaga.js";

interface JembatanServer {
    log(): Promise<BarisLog[]>;
    metrik(): Promise<ReturnType<typeof ringkasDari>>;
    /** Who is signed in and was here in the last minutes; the same person once per worker. */
    online(): Promise<Online[]>;
}
let jembatan: JembatanServer | null = null;
export const pasangServer = (j: JembatanServer): void => void (jembatan = j);
export const server = () => jembatan;
