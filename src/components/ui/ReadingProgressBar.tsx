import React from 'react';

export interface ReadingProgressBarProps {
  targetRef?: React.RefObject<HTMLElement | null>;
  wordsPerMinute?: number;
  showFloatingPill?: boolean;
  label?: string;
}

export const ReadingProgressBar: React.FC<ReadingProgressBarProps> = () => {
  return null;
};

export default ReadingProgressBar;
