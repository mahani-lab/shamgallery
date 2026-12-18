import React, { createContext, useCallback, useContext, useMemo } from 'react';
import { EditableText } from '../components/EditableText';
import { DEFAULT_SITE_CONTENT } from '../data/siteContent';
import { EditableContentMap } from '../types/store';

interface AdminLiveEditContextValue {
  editMode: boolean;
  content: EditableContentMap;
  hiddenElements?: Record<string, boolean>;
  onSave: (key: string, value: string) => void;
  onToggleHide?: (elementId: string, hide: boolean) => void;
  getText: (key: string, fallback?: string) => string;
}

const defaultGetText = (key: string, fallback = ''): string =>
  DEFAULT_SITE_CONTENT[key] || fallback || '';

const AdminLiveEditContext = createContext<AdminLiveEditContextValue>({
  editMode: false,
  content: DEFAULT_SITE_CONTENT,
  hiddenElements: {},
  onSave: () => undefined,
  onToggleHide: undefined,
  getText: defaultGetText,
});

export const AdminLiveEditProvider: React.FC<{
  editMode: boolean;
  content: EditableContentMap;
  hiddenElements?: Record<string, boolean>;
  onSave: (key: string, value: string) => void;
  onToggleHide?: (elementId: string, hide: boolean) => void;
  children: React.ReactNode;
}> = ({ editMode, content, hiddenElements, onSave, onToggleHide, children }) => {
  const getText = useCallback(
    (key: string, fallback = '') => {
      const val = content[key];
      if (typeof val === 'string' && val !== undefined) return val;
      return DEFAULT_SITE_CONTENT[key] || fallback || '';
    },
    [content]
  );

  const contextValue = useMemo(
    () => ({
      editMode,
      content,
      hiddenElements,
      onSave,
      onToggleHide,
      getText,
    }),
    [editMode, content, hiddenElements, onSave, onToggleHide, getText]
  );

  return (
    <AdminLiveEditContext.Provider value={contextValue}>
      {children}
    </AdminLiveEditContext.Provider>
  );
};

export function useAdminLiveEdit() {
  return useContext(AdminLiveEditContext);
}

interface AdminEditableTextProps {
  contentKey: string;
  fallback?: string;
  as?: 'span' | 'h1' | 'h2' | 'h3' | 'p';
  className?: string;
  multiline?: boolean;
  elementId?: string;
}

export const AdminEditableText: React.FC<AdminEditableTextProps> = ({
  contentKey,
  fallback,
  as = 'span',
  className = '',
  multiline = false,
  elementId,
}) => {
  const { editMode, getText, hiddenElements, onSave, onToggleHide } = useAdminLiveEdit();
  const resolvedId = elementId || `el:${contentKey}`;
  const value = getText(contentKey, fallback);
  const hidden = Boolean(hiddenElements?.[resolvedId]);

  return (
    <EditableText
      contentKey={contentKey}
      value={value}
      editMode={editMode}
      onSave={onSave}
      as={as}
      className={className}
      multiline={multiline}
      elementId={resolvedId}
      hidden={hidden}
      onToggleHide={onToggleHide}
    />
  );
};
