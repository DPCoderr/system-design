import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';

const yamlHighlightStyle = HighlightStyle.define([
  { tag: tags.propertyName, color: '#60a5fa' },
  { tag: tags.string, color: '#34d399' },
  { tag: tags.number, color: '#fbbf24' },
  { tag: [tags.bool, tags.null], color: '#c084fc' },
  { tag: tags.comment, color: '#64748b', fontStyle: 'italic' },
  { tag: [tags.punctuation, tags.separator, tags.bracket], color: '#94a3b8' },
  { tag: tags.keyword, color: '#f472b6' },
]);

const editorDarkTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      backgroundColor: '#0b101b',
      color: '#f1f5f9',
      fontSize: '12px',
      fontFamily: '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, monospace',
    },
    '.cm-scroller': {
      overflow: 'auto',
      lineHeight: '1.55',
      fontFamily: 'inherit',
    },
    '.cm-content': {
      caretColor: '#3b82f6',
      padding: '10px 0',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: '#3b82f6',
      borderLeftWidth: '2px',
    },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(59, 130, 246, 0.28)',
    },
    '.cm-activeLine': {
      backgroundColor: 'rgba(30, 41, 59, 0.45)',
    },
    '.cm-gutters': {
      backgroundColor: '#111827',
      color: '#64748b',
      borderRight: '1px solid #263248',
    },
    '.cm-activeLineGutter': {
      backgroundColor: '#172033',
      color: '#f1f5f9',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      padding: '0 8px 0 6px',
      minWidth: '28px',
    },
    '.cm-foldGutter .cm-gutterElement': {
      padding: '0 2px',
    },
    '.cm-lintRange-error': {
      backgroundImage: 'none',
      textDecoration: 'underline wavy #f43f5e',
      textUnderlineOffset: '2px',
    },
    '.cm-lintRange-warning': {
      backgroundImage: 'none',
      textDecoration: 'underline wavy #f59e0b',
      textUnderlineOffset: '2px',
    },
    '.cm-diagnostic-error': {
      borderLeft: '3px solid #f43f5e',
    },
    '.cm-diagnostic-warning': {
      borderLeft: '3px solid #f59e0b',
    },
    '.cm-tooltip': {
      backgroundColor: '#172033',
      border: '1px solid #263248',
      color: '#f1f5f9',
      borderRadius: '6px',
      fontSize: '11px',
    },
    '.cm-tooltip-lint': {
      padding: '4px 6px',
    },
    '&.cm-focused': {
      outline: 'none',
    },
  },
  { dark: true },
);

export const codeEditorThemeExtensions = [editorDarkTheme, syntaxHighlighting(yamlHighlightStyle)];
