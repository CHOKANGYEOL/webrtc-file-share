// Metro selects peer.web.ts or peer.native.ts at runtime.
import type { Peer } from './rtc';

export declare const unsetLimit: number | null;
export declare function createPeer(): Peer | Promise<Peer>;
