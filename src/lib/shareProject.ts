import { SavedProject } from '../constants';
import { UnifiedRuleConfig } from '../types/ruleEngine';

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

/**
 * Encodes a Unicode string to URL-safe Base64
 */
export function encodeToUrlSafeBase64(str: string): string {
  try {
    const utf8Bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < utf8Bytes.length; i++) {
      binary += String.fromCharCode(utf8Bytes[i]);
    }
    const b64 = btoa(binary);
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch (err) {
    console.error('Failed to encode base64', err);
    return encodeURIComponent(str);
  }
}

/**
 * Decodes a URL-safe Base64 string to a Unicode string
 */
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
  } catch (err) {
    try {
      return decodeURIComponent(b64Safe);
    } catch {
      throw new Error('Invalid project share token or corrupted data.');
    }
  }
}

/**
 * Compacts and serializes a project state into an URL-safe token
 */
export function serializeProjectState(
  project: SavedProject,
  studentInfo?: { studentName?: string; studentNotes?: string; ruleConfig?: UnifiedRuleConfig }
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
    result: project.result ? {
      connections: project.result.connections || [],
      wires: project.result.wires || [],
      code: project.result.code || '',
      breadboardGuide: project.result.breadboardGuide,
      sequentialGuides: project.result.sequentialGuides
    } : undefined
  };

  const json = JSON.stringify(payload);
  return encodeToUrlSafeBase64(json);
}

/**
 * Deserializes an encoded project state back into a SavedProject
 */
export function deserializeProjectState(token: string): {
  project: SavedProject;
  studentName?: string;
  studentNotes?: string;
  ruleConfig?: UnifiedRuleConfig;
} {
  const json = decodeFromUrlSafeBase64(token);
  const data: SharedProjectPayload = JSON.parse(json);

  if (!data || !Array.isArray(data.selectedComponentIds)) {
    throw new Error('Project structure is invalid: missing components list.');
  }

  const project: SavedProject = {
    id: data.id || ('proj_' + Math.random().toString(36).substring(2, 9)),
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
    result: data.result || {
      connections: [],
      code: '',
      wires: []
    }
  };

  return {
    project,
    studentName: data.studentName,
    studentNotes: data.studentNotes,
    ruleConfig: data.ruleConfig
  };
}

/**
 * API call to generate a unique short share link on the server
 */
export async function createServerShare(
  project: SavedProject,
  studentInfo?: { studentName?: string; studentNotes?: string; ruleConfig?: UnifiedRuleConfig }
): Promise<{ shareId: string; shareUrl: string }> {
  const clientPayload = serializeProjectState(project, studentInfo);
  
  try {
    const res = await fetch('/api/share-project', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project,
        studentName: studentInfo?.studentName,
        studentNotes: studentInfo?.studentNotes,
        ruleConfig: studentInfo?.ruleConfig,
        encodedPayload: clientPayload
      })
    });

    if (res.ok) {
      const data = await res.json();
      if (data.shareId) {
        const origin = window.location.origin;
        return {
          shareId: data.shareId,
          shareUrl: `${origin}/?p=${data.shareId}`
        };
      }
    }
  } catch (err) {
    console.warn('Backend share API unavailable, falling back to client-side encoded URL', err);
  }

  // Fallback to client-side hash URL
  const origin = window.location.origin;
  const hashUrl = `${origin}/#share=${clientPayload}`;
  return {
    shareId: 'local_' + project.id,
    shareUrl: hashUrl
  };
}

/**
 * Fetch a shared project by ID from the server
 */
export async function fetchServerShare(shareId: string): Promise<{
  project: SavedProject;
  studentName?: string;
  studentNotes?: string;
  ruleConfig?: UnifiedRuleConfig;
}> {
  const res = await fetch(`/api/share-project/${encodeURIComponent(shareId)}`);
  if (!res.ok) {
    throw new Error(`Project not found (status ${res.status})`);
  }
  const data = await res.json();
  if (!data || !data.project) {
    throw new Error('Invalid project response from server');
  }

  return {
    project: data.project,
    studentName: data.studentName,
    studentNotes: data.studentNotes,
    ruleConfig: data.ruleConfig
  };
}
