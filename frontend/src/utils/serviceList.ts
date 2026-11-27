export type SortKey = 'name' | 'status';
export type SortDir = 'asc' | 'desc';
export type ServiceState = 'Up' | 'Down' | undefined;

export interface ListView {
  search: string;
  sortKey: SortKey;
  sortDir: SortDir;
}

export const DEFAULT_VIEW: ListView = { search: '', sortKey: 'name', sortDir: 'asc' };

const STORAGE_KEY = 'dcm.dashboard.view';

export function loadView(): ListView {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VIEW;
    const v = JSON.parse(raw);
    return {
      search: typeof v?.search === 'string' ? v.search : DEFAULT_VIEW.search,
      sortKey: v?.sortKey === 'status' ? 'status' : 'name',
      sortDir: v?.sortDir === 'desc' ? 'desc' : 'asc',
    };
  } catch {
    return DEFAULT_VIEW;
  }
}

export function saveView(view: ListView): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(view));
  } catch {
    // storage 不可用時只是不記住，畫面照常
  }
}

// 狀態升冪 = Up 優先，未知（尚在載入）排最後
const statusRank = (s: ServiceState) => (s === 'Up' ? 0 : s === 'Down' ? 1 : 2);

export function filterAndSort(
  names: string[],
  statuses: Record<string, ServiceState>,
  view: ListView,
): string[] {
  const q = view.search.trim().toLowerCase();
  const filtered = q ? names.filter(n => n.toLowerCase().includes(q)) : [...names];
  const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });
  const dir = view.sortDir === 'asc' ? 1 : -1;
  return filtered.sort((a, b) => {
    if (view.sortKey === 'status') {
      const d = statusRank(statuses[a]) - statusRank(statuses[b]);
      if (d !== 0) return d * dir;
    }
    return byName(a, b) * (view.sortKey === 'name' ? dir : 1);
  });
}

export type ViewMode = 'list' | 'grid';

const MODE_KEY = 'dcm.dashboard.mode';

export function loadMode(): ViewMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'grid' ? 'grid' : 'list';
  } catch {
    return 'list';
  }
}

export function saveMode(mode: ViewMode): void {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // storage 不可用時只是不記住
  }
}
