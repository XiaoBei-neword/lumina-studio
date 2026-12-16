import React, { useCallback, useEffect, useRef, useState } from 'react';
import { EditorView } from './components/EditorView';
import { RecorderView } from './components/RecorderView';
import { TitleBar } from './components/TitleBar';
import { createDemoProject } from './engine/demoGenerator';
import type {
  ProjectSummary,
  RecordingConfig,
  StudioProject,
} from './types/studio';

export const App: React.FC = () => {
  const [activeView, setActiveView] = useState<'recorder' | 'editor'>('recorder');
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [currentProject, setCurrentProject] = useState<StudioProject | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const refreshProjects = useCallback(async () => {
    try {
      const list = await window.lumina.listProjects();
      setProjects(list || []);
    } catch {}
  }, []);

  useEffect(() => {
    refreshProjects();

    const offFinished = window.lumina.onRecordingFinished((proj) => {
      setCurrentProject(proj);
      setActiveView('editor');
      refreshProjects();
    });
    const offCancelled = window.lumina.onRecordingCancelled(() => {
      refreshProjects();
    });

    return () => {
      offFinished();
      offCancelled();
    };
  }, [refreshProjects]);

  const handleOpenProject = async (id: string) => {
    const proj = await window.lumina.loadProject(id);
    if (proj) {
      setCurrentProject(proj);
      setActiveView('editor');
    }
  };

  const handleDeleteProject = async (id: string) => {
    await window.lumina.deleteProject(id);
    if (currentProject?.id === id) {
      setCurrentProject(null);
      setActiveView('recorder');
    }
    refreshProjects();
  };

  const handleOpenDemo = () => {
    setCurrentProject(createDemoProject());
    setActiveView('editor');
  };

  const handleStartRecording = async (config: RecordingConfig) => {
    await window.lumina.startRecording(config);
  };

  const handleChangeProject = useCallback(
    (updater: (prev: StudioProject) => StudioProject) => {
      setCurrentProject((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (!next.isDemo) {
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = window.setTimeout(() => {
            window.lumina.saveProject(next).catch(() => {});
          }, 450);
        }
        return next;
      });
    },
    []
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B0C10] text-white overflow-hidden">
      <TitleBar
        activeView={activeView}
        hasProject={Boolean(currentProject)}
        projectName={currentProject?.name}
        onSwitchView={setActiveView}
      />

      {activeView === 'editor' && currentProject ? (
        <EditorView
          project={currentProject}
          onChangeProject={handleChangeProject}
        />
      ) : (
        <RecorderView
          projects={projects}
          onRefreshProjects={refreshProjects}
          onOpenProject={handleOpenProject}
          onDeleteProject={handleDeleteProject}
          onOpenDemo={handleOpenDemo}
          onStartRecording={handleStartRecording}
        />
      )}
    </div>
  );
};
