import {
  Cpu,
  Database,
  Globe,
  HardDrive,
  Layers,
  MessageSquare,
  MonitorSmartphone,
  Network,
  Scale,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentType, ConnectionProtocol, GroupColor } from '../../schema/types';

export const DND_COMPONENT_MIME = 'application/x-sysdesign-component';
export const DND_GROUP_TOKEN = 'group';

export const COMPONENT_ICONS: Record<ComponentType, LucideIcon> = {
  client: MonitorSmartphone,
  load_balancer: Scale,
  api_gateway: Network,
  cache: Zap,
  message_queue: MessageSquare,
  microservice: Cpu,
  database: Database,
  database_shard: Layers,
  cdn: Globe,
  blob_storage: HardDrive,
};

export const COMPONENT_ACCENT_CLASSES: Record<ComponentType, string> = {
  client: 'text-sky-400',
  load_balancer: 'text-blue-400',
  api_gateway: 'text-indigo-400',
  cache: 'text-emerald-400',
  message_queue: 'text-purple-400',
  microservice: 'text-cyan-400',
  database: 'text-amber-400',
  database_shard: 'text-orange-400',
  cdn: 'text-teal-400',
  blob_storage: 'text-slate-300',
};

export interface ProtocolStyle {
  label: string;
  stroke: string;
  badgeClass: string;
  dashed: boolean;
}

export const PROTOCOL_STYLES: Record<ConnectionProtocol, ProtocolStyle> = {
  http: {
    label: 'HTTP',
    stroke: '#3b82f6',
    badgeClass: 'border-blue-500/40 bg-blue-500/15 text-blue-300',
    dashed: false,
  },
  grpc: {
    label: 'gRPC',
    stroke: '#06b6d4',
    badgeClass: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
    dashed: false,
  },
  async: {
    label: 'Async',
    stroke: '#8b5cf6',
    badgeClass: 'border-purple-500/40 bg-purple-500/15 text-purple-300',
    dashed: true,
  },
  sql: {
    label: 'SQL',
    stroke: '#f59e0b',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    dashed: false,
  },
  cache: {
    label: 'Cache',
    stroke: '#10b981',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    dashed: false,
  },
  cdn: {
    label: 'CDN',
    stroke: '#14b8a6',
    badgeClass: 'border-teal-500/40 bg-teal-500/15 text-teal-300',
    dashed: false,
  },
};

export interface GroupColorStyle {
  label: string;
  borderClass: string;
  bgClass: string;
  pillClass: string;
  swatchClass: string;
}

export const GROUP_COLOR_STYLES: Record<GroupColor, GroupColorStyle> = {
  slate: {
    label: 'Slate',
    borderClass: 'border-slate-500/60',
    bgClass: 'bg-slate-800/20',
    pillClass: 'border-slate-500/50 bg-slate-800/90 text-slate-200',
    swatchClass: 'bg-slate-400',
  },
  blue: {
    label: 'Blue',
    borderClass: 'border-blue-500/60',
    bgClass: 'bg-blue-900/15',
    pillClass: 'border-blue-500/50 bg-blue-950/90 text-blue-200',
    swatchClass: 'bg-blue-500',
  },
  purple: {
    label: 'Purple',
    borderClass: 'border-purple-500/60',
    bgClass: 'bg-purple-900/15',
    pillClass: 'border-purple-500/50 bg-purple-950/90 text-purple-200',
    swatchClass: 'bg-purple-500',
  },
  emerald: {
    label: 'Emerald',
    borderClass: 'border-emerald-500/60',
    bgClass: 'bg-emerald-900/15',
    pillClass: 'border-emerald-500/50 bg-emerald-950/90 text-emerald-200',
    swatchClass: 'bg-emerald-500',
  },
  amber: {
    label: 'Amber',
    borderClass: 'border-amber-500/60',
    bgClass: 'bg-amber-900/15',
    pillClass: 'border-amber-500/50 bg-amber-950/90 text-amber-200',
    swatchClass: 'bg-amber-500',
  },
};
