import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../../src/App';

describe('App bootstrap', () => {
  it('renders the SysDesign.io local privacy shell', () => {
    render(<App />);
    expect(screen.getByText('SysDesign.io')).toBeInTheDocument();
    expect(screen.getByText('100% Local')).toBeInTheDocument();
  });
});
