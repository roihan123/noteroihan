import { useState, useEffect } from 'react';
import { Server, ThemeProps } from '../types';

interface Props {
  theme: ThemeProps;
  activeServerId?: number;
  onSelectServer: (server: Server) => void;
}

export default function ServerSidebar({ theme, activeServerId, onSelectServer }: Props) {
  const [servers, setServers] = useState<Server[]>([]);
  const [isCreatingServer, setIsCreatingServer] = useState(false);
  const [newServerName, setNewServerName] = useState('');

  // Fetch servers exactly once on mount
  useEffect(() => {
    const initServers = async () => {
      try {
        const fetchedServers = await window.api.getServers();
        if (fetchedServers.length === 0) {
          const defaultServer = await window.api.createServer('Home');
          setServers([defaultServer]);
          onSelectServer(defaultServer);
        } else {
          setServers(fetchedServers);
          onSelectServer(fetchedServers[0]);
        }
      } catch (error) {
        console.error("Failed to fetch servers:", error);
      }
    };
    initServers();
  }, []);

  const handleDeleteServer = async (id: number) => {
    if (window.confirm("Delete this server? ALL channels and notes inside will be destroyed forever!")) {
      await window.api.deleteServer(id);
      setServers((prev) => prev.filter(s => s.id !== id));
    }
  };

  const confirmCreateServer = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && newServerName.trim() !== '') {
      try {
        const newServer = await window.api.createServer(newServerName.trim());
        setServers((prev) => [...prev, newServer]);
        onSelectServer(newServer);
        setIsCreatingServer(false);
        setNewServerName('');
      } catch (error) {
        console.error("Failed to create server:", error);
      }
    } else if (e.key === 'Escape') {
      setIsCreatingServer(false);
      setNewServerName('');
    }
  };

  return (
    <div className={`w-[72px] flex flex-col items-center py-3 space-y-2 overflow-y-auto ${theme.bgCol1}`}>
      {servers.map((server) => (
        <div 
          key={server.id}
          onClick={() => onSelectServer(server)}
          onContextMenu={() => handleDeleteServer(server.id)}
          className={`w-12 h-12 rounded-[24px] flex items-center justify-center font-bold cursor-pointer transition-all duration-200 ${
            activeServerId === server.id ? 'bg-[#5865F2] text-white rounded-[16px]' : 'bg-[#313338] text-gray-200 hover:rounded-[16px] hover:bg-[#5865F2]'
          }`}
          title={`${server.name} (Right-click to delete)`}
        >
          {server.name.charAt(0).toUpperCase()}
        </div>
      ))}
      
      <div className="w-8 h-[2px] bg-[#2B2D31] rounded my-2"></div>
      
      <div 
        onClick={() => setIsCreatingServer(true)}
        className="w-12 h-12 rounded-[24px] bg-[#313338] text-green-500 hover:bg-green-500 hover:text-white flex items-center justify-center text-2xl cursor-pointer transition-all duration-200 hover:rounded-xl"
        title="Add a Folder"
      >
        +
      </div>

      {isCreatingServer && (
        <div onClick={() => setIsCreatingServer(false)} className="absolute inset-0 bg-black/70 z-50 flex items-center justify-center">
          <div onClick={(e) => e.stopPropagation()} className="bg-[#313338] p-6 rounded-lg shadow-xl w-96 text-center animate-in zoom-in-95">
            <h2 className="text-white text-2xl font-bold mb-2">Create Your Server</h2>
            <div className="text-left mt-6">
              <label className="text-xs font-bold text-gray-300 uppercase mb-2 block">Server Name</label>
              <input 
                autoFocus
                type="text"
                value={newServerName}
                onChange={(e) => setNewServerName(e.target.value)}
                onKeyDown={confirmCreateServer}
                className="w-full bg-[#1E1F22] text-gray-200 p-2 rounded outline-none border border-black focus:border-blue-500 transition-colors"
                placeholder="My Awesome Server"
              />
            </div>
            <button onClick={() => setIsCreatingServer(false)} className="mt-4 text-xs text-gray-400 hover:text-white underline">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}