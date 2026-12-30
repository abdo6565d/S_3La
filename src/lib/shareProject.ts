import { SavedProject } from '../constants';
import { UnifiedRuleConfig } from '../types/ruleEngine';

/**
 * Project sharing on the fully static GitHub Pages build.
 *
 * There is no server-side store anymore, so a share link carries the
 * whole project encoded in the URL itself (#share=<token>). Links are
 * longer than the old server short links, but they work forever with
 * zero backend. Old short links (?p=s_xxxxxx) cannot be resolved.
 */

export interface SharedProjectPayload {
  version: 1;
  id: string;
  name: string;
  intent: string;
  studentName?: string;
  studentNotes?: string;
  timestamp: number;
  selectedComponentIds: string[];
  componentCounts?: Record<string, number>;
  ledColors?: string[];
  resistorValueCounts?: any[];
  resistors?: any[];
  componentConnectionModes?: Record<string, string>;
  customPinOverrides?: Record<string, Record<string, string>>;
  ruleConfig?: UnifiedRuleConfig;
  result?: any;
}

export function encodeToUrlSafeBase64(str: string): string {
  const utf8Bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < utf8Bytes.length; i++) {
    binary += String.fromCharCode(utf8Bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeFromUrlSafeBase64(b64Safe: string): string {
  try {
    let b64 = b64Safe.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4 !== 0) {
      b64 += '=';
    }
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return decodeURIComponent(b64Safe);
  }
}

export function serializeProjectState(
  project: SavedProject,
  studentInfo?: { studentName?: string; studentNotes?: string; ruleConfig?: UnifiedRuleConfig },
): string {
  const payload: SharedProjectPayload = {
    version: 1,
    id: project.id,
    name: project.name || 'Untitled STEAM Circuit',
    intent: project.intent || 'Hardware Circuit',
    studentName: studentInfo?.studentName?.trim() || undefined,
    studentNotes: studentInfo?.studentNotes?.trim() || undefined,
    timestamp: project.timestamp || Date.now(),
    selectedComponentIds: project.selectedComponentIds || [],
    componentCounts: project.componentCounts,
    ledColors: project.ledColors,
    resistorValueCounts: project.resistorValueCounts,
    resistors: project.resistors,
    componentConnectionModes: project.componentConnectionModes as any,
    customPinOverrides: project.customPinOverrides,
    ruleConfig: studentInfo?.ruleConfig || (project as any).ruleConfig,
    result: project.result
      ? {
          connections: project.result.connections || [],
          wires: project.result.wires || [],
          code: project.result.code || '',
          sketches: project.result.sketches,
          breadboardGuide: project.result.breadboardGuide,
          sequentialGuides: project.result.sequentialGuides,
        }
      : undefined,
  };
  return encodeToUrlSafeBase64(JSON.stringify(payload));
}

export function deserializeProjectState(token: string): {
  project: SavedProject;
  studentName?: string;
  studentNotes?: string;
  ruleConfig?: UnifiedRuleConfig;
} {
  const data: SharedProjectPayload = JSON.parse(decodeFromUrlSafeBase64(token));
  if (!data || !Array.isArray(data.selectedComponentIds)) {
    throw new Error('Project structure is invalid: missing components list.');
  }
  const project: SavedProject = {
    id: data.id || 'proj_' + Math.random().toString(36).substring(2, 9),
    name: data.name || 'Shared Project',
    intent: data.intent || 'STEAM Hardware Project',
    timestamp: data.timestamp || Date.now(),
    selectedComponentIds: data.selectedComponentIds,
    componentCounts: data.componentCounts || {},
    ledColors: data.ledColors || ['Red'],
    resistorValueCounts: data.resistorValueCounts,
    resistors: data.resistors,
    componentConnectionModes: (data.componentConnectionModes as any) || {},
    customPinOverrides: data.customPinOverrides || {},
    result: data.result || { connections: [], code: '', wires: [] },
  };
  return {
    project,
    studentName: data.studentName,
    studentNotes: data.studentNotes,
    ruleConfig: data.ruleConfig,
  };
}

/**
 * Creates a self-contained share link. Kept under the old name so the
 * UI does not change; no server is involved anymore. The current path
 * is preserved so links work under the GitHub Pages /Steam-Lab/ base.
 */
export async function createServerShare(
  project: SavedProject,
  studentInfo?: { studentName?: string; studentNotes?: string; ruleConfig?: UnifiedRuleConfig },
): Promise<{ shareId: string; shareUrl: string }> {
  const token = serializeProjectState(project, studentInfo);
  const base = `${window.location.origin}${window.location.pathname}`;
  return {
    shareId: token,
    shareUrl: `${base}#share=${token}`,
  };
}

/**
 * Resolves a share id. New ids are the encoded token itself; old
 * server short ids (s_xxxxxx) throw a clear error.
 */
export async function fetchServerShare(shareId: string): Promise<{
  project: SavedProject;
  studentName?: string;
  studentNotes?: string;
  ruleConfig?: UnifiedRuleConfig;
}> {
  try {
    return deserializeProjectState(decodeURIComponent(shareId));
  } catch {
    throw new Error(
      'This share link cannot be opened. Old short links stopped working when the site became fully static; ask for a new link.',
    );
  }
}
