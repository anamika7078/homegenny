import { apiClient } from './client';

/**
 * HRMS API calls (HRMS_PLAN.md P1 onwards), kept apart from the large client
 * so each phase adds its calls here. Responses are already unwrapped from
 * `{ success, data }` by the client's interceptor.
 */
export type OrgType = 'entities' | 'business-units' | 'departments' | 'designations' | 'grades';

/** Saves a downloaded Blob under a file name. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const hrmsApi = {
  // organisation
  orgStructure: () => apiClient.get('/org/structure') as Promise<any>,
  orgCreate: (type: OrgType, body: Record<string, unknown>) => apiClient.post(`/org/${type}`, body) as Promise<any>,
  orgUpdate: (type: OrgType, id: string, body: Record<string, unknown>) => apiClient.put(`/org/${type}/${id}`, body) as Promise<any>,
  orgClose: (type: OrgType, id: string, body: Record<string, unknown>) => apiClient.post(`/org/${type}/${id}/close`, body) as Promise<any>,
  orgRequests: (status = 'PENDING') => apiClient.get('/org/change-requests', { params: { status } }) as Promise<any[]>,
  orgApprove: (id: string, note?: string) => apiClient.post(`/org/change-requests/${id}/approve`, { note }) as Promise<any>,
  orgReject: (id: string, note: string) => apiClient.post(`/org/change-requests/${id}/reject`, { note }) as Promise<any>,

  // reference lists and settings
  reference: () => apiClient.get('/hrms/reference') as Promise<any>,
  settings: () => apiClient.get('/hrms/settings') as Promise<any>,
  saveSettings: (body: Record<string, unknown>) => apiClient.put('/hrms/settings', body) as Promise<any>,
  customFields: () => apiClient.get('/hrms/custom-fields') as Promise<any[]>,
  addCustomField: (body: Record<string, unknown>) => apiClient.post('/hrms/custom-fields', body) as Promise<any>,
  updateCustomField: (id: string, body: Record<string, unknown>) => apiClient.put(`/hrms/custom-fields/${id}`, body) as Promise<any>,

  // one employee
  profile: (id: string) => apiClient.get(`/employees/${id}/profile`) as Promise<any>,
  jobHistory: (id: string) => apiClient.get(`/employees/${id}/job-history`) as Promise<any[]>,
  createEmployee: (body: Record<string, unknown>) => apiClient.post('/employees', body) as Promise<any>,
  updateEmployee: (id: string, body: Record<string, unknown>) => apiClient.put(`/employees/${id}`, body) as Promise<any>,
  setStatus: (id: string, body: { status: string; reason: string; effectiveFrom?: string }) => apiClient.patch(`/employees/${id}/status`, body) as Promise<any>,
  addFamily: (id: string, body: Record<string, unknown>) => apiClient.post(`/employees/${id}/family`, body) as Promise<any>,
  updateFamily: (id: string, memberId: string, body: Record<string, unknown>) => apiClient.put(`/employees/${id}/family/${memberId}`, body) as Promise<any>,
  removeFamily: (id: string, memberId: string) => apiClient.delete(`/employees/${id}/family/${memberId}`) as Promise<any>,
  bank: (id: string) => apiClient.get(`/employees/${id}/bank`) as Promise<any>,
  changeBank: (id: string, body: Record<string, unknown>) => apiClient.post(`/employees/${id}/bank`, body) as Promise<any>,
  verifyBank: (id: string, rowId: string) => apiClient.post(`/employees/${id}/bank/${rowId}/verify`) as Promise<any>,

  // maker-checker
  changeRequests: (status = 'PENDING') => apiClient.get('/hrms/employee-change-requests', { params: { status } }) as Promise<any[]>,
  approveChange: (id: string, note?: string) => apiClient.post(`/hrms/employee-change-requests/${id}/approve`, { note }) as Promise<any>,
  rejectChange: (id: string, note: string) => apiClient.post(`/hrms/employee-change-requests/${id}/reject`, { note }) as Promise<any>,

  // bulk
  importTemplate: () => apiClient.get('/hrms/employees/import-template', { responseType: 'blob' }) as unknown as Promise<Blob>,
  importFile: (file: File, mode: 'check' | 'commit') => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post('/hrms/employees/import', form, { params: { mode } }) as Promise<any>;
  },
  exportEmployees: (params: Record<string, string | undefined>) =>
    apiClient.get('/hrms/employees/export', { params, responseType: 'blob' }) as unknown as Promise<Blob>,
  exportLogs: () => apiClient.get('/hrms/employees/export-logs') as Promise<any[]>,

  // backfill
  backfillPreview: () => apiClient.get('/hrms/backfill-field-staff') as Promise<any>,
  backfillRun: (staff_ids?: string[]) => apiClient.post('/hrms/backfill-field-staff', { staff_ids }) as Promise<any>,
};

export const fmtDate = (v?: string | null) => {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
export const todayIso = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
export const errMsg = (e: unknown) => (e as Error)?.message || 'Something went wrong';
