export interface Note {
  id: number;
  channel_id: number;
  content: string;
  timestamp: string;
  is_edited?: boolean;
}

export interface Channel {
  id: number;
  server_id: number;
  name: string;
}

export interface Server {
  id: number;
  name: string;
  imageUrl?: string;
}

export interface ThemeProps {
  bgCol1: string;
  bgCol2: string;
  bgCol3: string;
  textColor: string;
}