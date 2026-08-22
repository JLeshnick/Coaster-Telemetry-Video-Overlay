import { Plus, FolderOpen } from 'lucide-react';
import { useUIStore } from '@/stores/useUIStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useState } from 'react';
import { ProjectModal } from '@/components/config/ProjectModal';
import { CoasterIcon } from '@/components/icons/CoasterIcon';

export function StartScreen() {
  const setStep = useUIStore((s) => s.setStep);
  const [showLoadModal, setShowLoadModal] = useState(false);

  const handleNewProject = () => {
    useHUDStore.getState().reset();
    usePlaybackStore.getState().reset();
    useProjectStore.getState().reset();
    localStorage.removeItem('hud-storage');
    localStorage.removeItem('playback-storage');
    setStep('upload');
  };

  return (
    <div
      className="flex-1 flex items-center justify-center p-6 relative select-none"
      style={{ backgroundColor: 'var(--t-bg)' }}
    >
      <div className="max-w-xl w-full z-10 flex flex-col items-center text-center">
        
        {/* Brand Header */}
        <div className="flex flex-col items-center gap-3 mb-10">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center border shadow-lg mb-2"
            style={{
              borderColor: 'var(--t-border)',
              backgroundColor: 'var(--t-card)',
            }}
          >
            <CoasterIcon className="w-10 h-8" style={{ color: 'var(--t-primary)' }} />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight" style={{ color: 'var(--t-text)' }}>
            Coaster HUD Studio
          </h1>
          <p className="text-sm max-w-md font-normal leading-relaxed" style={{ color: 'var(--t-text-muted)' }}>
            Build broadcast-quality telemetry overlays for roller coaster POV videos directly in the browser.
          </p>
        </div>

        {/* Action Choice Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
          <button
            onClick={handleNewProject}
            className="group flex flex-col items-center text-center gap-3 p-6 rounded-xl border transition-all cursor-pointer shadow-xs hover:border-[var(--t-primary)]"
            style={{
              borderColor: 'var(--t-border)',
              backgroundColor: 'var(--t-card)',
            }}
          >
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 border"
              style={{
                borderColor: 'var(--t-border)',
                backgroundColor: 'var(--t-bg-alt)',
              }}
            >
              <Plus className="w-5 h-5 text-[var(--t-primary)]" />
            </div>
            <div>
              <h2 className="text-sm font-bold mb-1" style={{ color: 'var(--t-text)' }}>
                New Ride Project
              </h2>
              <p className="text-xs" style={{ color: 'var(--t-text-muted)' }}>
                Import fresh POV video & Coaster Logger telemetry CSVs.
              </p>
            </div>
          </button>

          <button
            onClick={() => setShowLoadModal(true)}
            className="group flex flex-col items-center text-center gap-3 p-6 rounded-xl border transition-all cursor-pointer shadow-xs hover:border-[var(--t-primary)]"
            style={{
              borderColor: 'var(--t-border)',
              backgroundColor: 'var(--t-card)',
            }}
          >
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 border"
              style={{
                borderColor: 'var(--t-border)',
                backgroundColor: 'var(--t-bg-alt)',
              }}
            >
              <FolderOpen className="w-5 h-5 text-[var(--t-primary)]" />
            </div>
            <div>
              <h2 className="text-sm font-bold mb-1" style={{ color: 'var(--t-text)' }}>
                Load Existing Project
              </h2>
              <p className="text-xs" style={{ color: 'var(--t-text-muted)' }}>
                Continue working on a previously saved project JSON file.
              </p>
            </div>
          </button>
        </div>
      </div>

      <ProjectModal 
        isOpen={showLoadModal} 
        mode="load" 
        onClose={() => setShowLoadModal(false)} 
      />
    </div>
  );
}
