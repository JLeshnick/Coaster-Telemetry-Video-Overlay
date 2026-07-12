import { useState, useEffect, useCallback } from 'react';
import { 
  Settings, Folder, HardDrive, Cpu, Palette, Loader2, Activity
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { ProjectsTab } from './settings/ProjectsTab';
import { PathsTab } from './settings/PathsTab';
import { AppearanceTab } from './settings/AppearanceTab';
import { DiagnosticsTab } from './settings/DiagnosticsTab';
import { AppTab } from './settings/AppTab';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

interface AppSettings {
  projectsDir: string;
  defaultOpenDir: string;
  defaultExportDir: string;
}

interface LocalProject {
  id: string;
  name: string;
  filePath: string;
  updatedAt: number;
  videoFilePath?: string;
}

type TabKey = 'projects' | 'paths' | 'appearance' | 'diagnostics' | 'app';

export function SettingsModal({ isOpen, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<TabKey>('projects');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [projects, setProjects] = useState<LocalProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);

  // App Update states
  const [updateChecking, setUpdateChecking] = useState(false);
  const [updateResult, setUpdateResult] = useState<string | null>(null);

  const [slideDirection, setSlideDirection] = useState<'top' | 'bottom'>('bottom');
  const [prevTab, setPrevTab] = useState<TabKey>(activeTab);

  useEffect(() => {
    if (activeTab !== prevTab) {
      const order: Record<TabKey, number> = { projects: 0, paths: 1, appearance: 2, diagnostics: 3, app: 4 };
      const currentIdx = order[activeTab] ?? 0;
      const prevIdx = order[prevTab] ?? 0;
      setSlideDirection(currentIdx > prevIdx ? 'bottom' : 'top');
      setPrevTab(activeTab);
    }
  }, [activeTab, prevTab]);

  const electronAPI = (window as any).electronAPI;

  const loadSettingsAndProjects = useCallback(async () => {
    if (!electronAPI) return;
    try {
      const activeSettings = await electronAPI.getSettings();
      setSettings(activeSettings);

      setLoadingProjects(true);
      const projectList = await electronAPI.listProjects();
      setProjects(projectList || []);
    } catch (err) {
      console.error('Failed to load settings or projects:', err);
    } finally {
      setLoadingProjects(false);
    }
  }, [electronAPI]);

  useEffect(() => {
    if (isOpen) {
      loadSettingsAndProjects();
      setUpdateResult(null);
    }
  }, [isOpen, loadSettingsAndProjects]);

  const handleSelectDir = async (key: keyof AppSettings, title: string) => {
    if (!electronAPI || !settings) return;
    try {
      const selected = await electronAPI.selectDirectory(title);
      if (selected) {
        const updated = { ...settings, [key]: selected };
        const saved = await electronAPI.setSettings(updated);
        setSettings(saved);
        if (key === 'projectsDir') {
          setLoadingProjects(true);
          const projectList = await electronAPI.listProjects();
          setProjects(projectList || []);
          setLoadingProjects(false);
        }
      }
    } catch (err) {
      console.error('Failed to select directory:', err);
    }
  };

  const handleOpenDir = async (dirPath: string) => {
    if (!electronAPI) return;
    try {
      await electronAPI.openDirectory(dirPath);
    } catch (err) {
      console.error('Failed to open directory:', err);
    }
  };

  const handleCheckForUpdates = async () => {
    if (!electronAPI) return;
    setUpdateChecking(true);
    setUpdateResult(null);
    try {
      const res = await electronAPI.checkForUpdates();
      if (res.success) {
        if (res.updateInfo) {
          setUpdateResult(`New version available: ${res.updateInfo.version}`);
        } else {
          setUpdateResult('Your application is up to date.');
        }
      } else {
        setUpdateResult(`Update check failed: ${res.message || res.error}`);
      }
    } catch (e: any) {
      setUpdateResult(`Error checking updates: ${e.message}`);
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleResetLocalStorage = () => {
    if (confirm('Are you sure you want to clear your local workspace cache? This resets your live layout edits but does NOT delete your saved project files.')) {
      localStorage.clear();
      window.location.reload();
    }
  };

  const NAV_TABS: { key: TabKey; icon: React.ReactNode; label: string; description: string }[] = [
    {
      key: 'projects',
      icon: <Folder className="w-4 h-4" />,
      label: 'Projects',
      description: 'Browse & preview'
    },
    {
      key: 'paths',
      icon: <HardDrive className="w-4 h-4" />,
      label: 'Storage',
      description: 'File directories'
    },
    {
      key: 'appearance',
      icon: <Palette className="w-4 h-4" />,
      label: 'Appearance',
      description: 'Themes & display'
    },
    {
      key: 'diagnostics',
      icon: <Activity className="w-4 h-4" />,
      label: 'Diagnostics',
      description: 'Sensor data health'
    },
    {
      key: 'app',
      icon: <Cpu className="w-4 h-4" />,
      label: 'Application',
      description: 'Info & updates'
    },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-[var(--t-bg)] border border-[var(--t-border-card)] text-[var(--t-text)] w-[90vw] max-w-[90vw] h-[90vh] flex flex-col p-0 gap-0 overflow-hidden shadow-2xl rounded-xl z-50" showCloseButton={true}>
        
        {/* MODAL HEADER */}
        <DialogHeader className="flex flex-row items-center gap-3 border-b border-[var(--t-border)] px-6 py-4 shrink-0 bg-[var(--t-card)]">
          <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-[var(--t-primary)]/15 border border-[var(--t-primary)]/20 shrink-0">
            <Settings className="w-4 h-4 text-[var(--t-primary)]" />
          </div>
          <div className="flex-1 min-w-0">
            <DialogTitle className="text-base font-bold text-[var(--t-text)] leading-none">Settings & Project Manager</DialogTitle>
            <DialogDescription className="text-[10px] text-[var(--t-text-muted)] mt-0.5 leading-none">
              Configure app preferences, manage projects, and customize appearance
            </DialogDescription>
          </div>
        </DialogHeader>
 
        {settings ? (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            
            {/* SIDEBAR TABS */}
            <div className="w-52 border-r border-[var(--t-border)] flex flex-col py-3 px-2.5 gap-0.5 shrink-0 bg-[var(--t-bg-alt)]">
              {NAV_TABS.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all duration-150 group cursor-pointer border border-transparent',
                    activeTab === tab.key
                      ? 'bg-[var(--t-primary)]/12 border-[var(--t-primary)]/25 text-[var(--t-primary)]'
                      : 'text-[var(--t-text-muted)] hover:text-[var(--t-text)] hover:bg-[var(--t-panel)]'
                  )}
                >
                  <span className={cn('shrink-0 transition-colors', activeTab === tab.key ? 'text-[var(--t-primary)]' : 'text-[var(--t-text-muted)] group-hover:text-[var(--t-text)]')}>
                    {tab.icon}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold leading-none">{tab.label}</div>
                    <div className={cn('text-[9px] mt-0.5 leading-none truncate font-normal', activeTab === tab.key ? 'text-[var(--t-primary)]/70' : 'text-[var(--t-text-muted)]/50')}>
                      {tab.description}
                    </div>
                  </div>
                </button>
              ))}
 
              {/* Sidebar footer */}
              <div className="mt-auto pt-3 px-1 border-t border-[var(--t-border)]">
                <p className="text-[9px] text-[var(--t-text-muted)] opacity-60 leading-relaxed font-semibold">
                  Coaster HUD Studio
                </p>
                <p className="text-[9px] text-[var(--t-text-muted)] opacity-40">v1.0.1</p>
              </div>
            </div>
 
            {/* MAIN CONTENT AREA */}
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
              <div key={activeTab} className={`w-full h-full flex flex-col min-h-0 overflow-hidden ${slideDirection === 'bottom' ? 'animate-slide-in-bottom' : 'animate-slide-in-top'}`}>
                {activeTab === 'projects' && (
                  <ProjectsTab 
                    projects={projects}
                    loadingProjects={loadingProjects}
                    setProjects={setProjects}
                    onCloseSettings={onClose}
                  />
                )}
   
                {activeTab === 'paths' && (
                  <PathsTab 
                    settings={settings}
                    handleOpenDir={handleOpenDir}
                    handleSelectDir={handleSelectDir}
                  />
                )}
   
                {activeTab === 'appearance' && (
                  <AppearanceTab />
                )}
   
                {activeTab === 'diagnostics' && (
                  <DiagnosticsTab />
                )}
   
                {activeTab === 'app' && (
                  <AppTab 
                    handleCheckForUpdates={handleCheckForUpdates}
                    updateChecking={updateChecking}
                    updateResult={updateResult}
                    handleResetLocalStorage={handleResetLocalStorage}
                  />
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="h-full flex-1 flex items-center justify-center gap-2 text-[var(--t-text-muted)] bg-[var(--t-bg)]">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--t-primary)]" />
            <span className="text-xs">Loading app settings...</span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
