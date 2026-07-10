import { Activity, Plus, FolderOpen } from 'lucide-react';
import { useUIStore } from '@/stores/useUIStore';
import { useProjectStore } from '@/stores/useProjectStore';
import { useHUDStore } from '@/stores/useHUDStore';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { useState } from 'react';
import { ProjectModal } from '@/components/config/ProjectModal';

export function StartScreen() {
  const setStep = useUIStore((s) => s.setStep);
  const [showLoadModal, setShowLoadModal] = useState(false);

  const handleNewProject = () => {
    // Reset stores completely to clear out any previous project's settings
    useHUDStore.getState().reset();
    usePlaybackStore.getState().reset();
    useProjectStore.getState().reset();
    
    // Explicitly wipe local storage just in case so reloads don't revive it
    localStorage.removeItem('hud-storage');
    localStorage.removeItem('playback-storage');

    setStep('upload');
  };

  return (
    <div className="flex-1 flex items-center justify-center p-6 relative" style={{ background: 'var(--t-bg)' }}>
      {/* Cool background effect */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute inset-0 opacity-[0.03]" style={{
          backgroundImage: 'radial-gradient(circle at 50% 50%, white 1px, transparent 1px)',
          backgroundSize: '32px 32px'
        }} />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full blur-[120px] pointer-events-none" style={{ background: 'var(--t-glow)' }} />
      </div>

      <div className="max-w-4xl w-full z-10 flex flex-col items-center">
        <div className="flex flex-col items-center gap-4 mb-16 text-center">
          <div className="w-16 h-16 rounded-2xl flex items-center justify-center border border-white/10 mb-2" style={{ background: 'linear-gradient(to bottom right, var(--t-btn-bg), var(--t-panel))' }}>
            <Activity className="w-8 h-8" style={{ color: 'var(--t-primary)' }} />
          </div>
          <h1 className="text-4xl font-bold text-white tracking-tight">Coaster HUD Studio</h1>
          <p className="text-white/50 max-w-md text-lg">Build stunning telemetry overlays for your roller coaster POV videos.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-2xl">
          <button
            onClick={handleNewProject}
            className="group relative flex flex-col items-center text-center gap-4 p-8 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all cursor-pointer hover:border-[var(--t-primary)]/50"
          >
            <div className="w-14 h-14 rounded-full flex items-center justify-center group-hover:scale-110 transition-all" style={{ background: 'var(--t-btn-bg)' }}>
              <Plus className="w-6 h-6" style={{ color: 'var(--t-primary)' }} />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white mb-1">New Project</h2>
              <p className="text-sm text-white/50">Start fresh with a new video and telemetry dataset.</p>
            </div>
          </button>

          <button
            onClick={() => setShowLoadModal(true)}
            className="group relative flex flex-col items-center text-center gap-4 p-8 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all cursor-pointer hover:border-[var(--t-secondary)]/50"
          >
            <div className="w-14 h-14 rounded-full flex items-center justify-center group-hover:scale-110 transition-all" style={{ background: 'color-mix(in srgb, var(--t-secondary) 20%, transparent)' }}>
              <FolderOpen className="w-6 h-6" style={{ color: 'var(--t-secondary)' }} />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white mb-1">Load Project</h2>
              <p className="text-sm text-white/50">Continue working on a previously saved project.</p>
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
