import * as rawFs from 'node:fs';
import * as rawOs from 'node:os';
import * as rawPath from 'node:path';
import * as rawProcess from 'node:process';

export interface NodeFsSubset {
  existsSync(filePath: string): boolean;
  readFileSync(filePath: string, encoding: 'utf-8'): string;
  readFileSync(filePath: string): Uint8Array;
}

export interface NodeOsSubset {
  homedir(): string;
}

export interface NodePathSubset {
  join(...paths: string[]): string;
}

export interface NodeProcessSubset {
  platform?: string;
  env?: Record<string, string | undefined>;
}

export const nodeFs = rawFs as unknown as NodeFsSubset;
export const nodeOs = rawOs as unknown as NodeOsSubset;
export const nodePath = rawPath as unknown as NodePathSubset;
export const nodeProcess = rawProcess as unknown as NodeProcessSubset;

export function getNodeProcess(): NodeProcessSubset {
  return nodeProcess;
}
