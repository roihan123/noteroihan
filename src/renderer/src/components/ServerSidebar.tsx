import { useState, useEffect } from 'react';
import { Server, ThemeProps } from '../types';

interface Props {
  theme: ThemeProps;
  activeServerId?: number;
  onSelectServer: (server: Server) => void;
}

export default function ServerSidebar({ theme, activeServerId, onSelectServer }: Props) {
  const [servers, setServers] = useState<Server[]>([]);
  
  // Create Server State
  const [isCreatingServer, setIsCreatingServer] = useState(false);
  const [newServerName, setNewServerName] = useState('');

  // Settings Modal State
  const [editingServer, setEditingServer] = useState<Server | null>(null);
  const [editName, setEditName] = useState('');
  const [editImage, setEditImage] = useState('');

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

  const handleRightClick = (e: React.MouseEvent, server: Server) => {
    e.preventDefault(); 
    setEditingServer(server);
    setEditName(server.name);
    // @ts-ignore
    setEditImage(server.imageUrl || ''); 
  };

  // ⚡ OPTIMISTIC UI: Instant save without waiting for DB
  const saveServerEdit = async () => {
    if (!editingServer) return;

    // 1. Update React state immediately
    setServers((prev) => 
      prev.map(s => s.id === editingServer.id 
        ? { ...s, name: editName, imageUrl: editImage } as Server 
        : s
      )
    );
    
    const serverId = editingServer.id;
    setEditingServer(null); // Close modal immediately

    // 2. Fire and forget DB update
    try {
      await window.api.updateServer(serverId, editName, editImage);
    } catch (error) {
      console.error("Failed to save to database:", error);
    }
  };

  const handleDeleteServer = async (id: number) => {
    if (window.confirm("Delete this server? ALL channels and notes inside will be destroyed forever!")) {
      setServers((prev) => prev.filter(s => s.id !== id)); // Instant UI update
      setEditingServer(null);
      await window.api.deleteServer(id);
    }
  };

  // ⚡ OPTIMISTIC UI: Instant create
  const confirmCreateServer = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && newServerName.trim() !== '') {
      const tempName = newServerName.trim();
      
      // 1. Create a temporary server with a fake ID
      const tempId = Date.now(); 
      const tempServer = { id: tempId, name: tempName } as Server;
      
      // 2. Update UI instantly
      setServers((prev) => [...prev, tempServer]);
      onSelectServer(tempServer);
      setIsCreatingServer(false);
      setNewServerName('');

      // 3. Swap fake ID with real DB ID in the background
      try {
        const actualServer = await window.api.createServer(tempName);
        setServers((prev) => prev.map(s => s.id === tempId ? actualServer : s));
        onSelectServer(actualServer); 
      } catch (error) {
        console.error("Failed to create server:", error);
        setServers((prev) => prev.filter(s => s.id !== tempId)); // Rollback if failed
      }
    } else if (e.key === 'Escape') {
      setIsCreatingServer(false);
      setNewServerName('');
    }
  };

  const handleSelectImage = async () => {
    try {
      const filePath = await window.api.selectImage();
      if (filePath) setEditImage(filePath);
    } catch (error) {
      console.error("Image selection failed:", error);
    }
  };

  return (
    // 🎨 RESPONSIVE FIX: shrink-0 keeps the width at exactly 72px regardless of screen size
    <div className={`shrink-0 hidden sm:flex w-[72px] flex-col items-center py-3 space-y-2 overflow-y-auto ${theme.bgCol1}`}>
      
      {servers.map((server) => {
        // @ts-ignore
        const hasImage = !!server.imageUrl;
        
        return (
          <div 
            key={server.id}
            onClick={() => onSelectServer(server)}
            onContextMenu={(e) => handleRightClick(e, server)}
            className={`group shrink-0 w-12 h-12 flex items-center justify-center font-bold cursor-pointer transition-all duration-200 overflow-hidden ${
              activeServerId === server.id 
                ? 'bg-[#5865F2] text-white rounded-[16px]' 
                : 'bg-[#313338] text-gray-200 rounded-[24px] hover:rounded-[16px] hover:bg-[#5865F2]'
            }`}
            title={`${server.name} (Right-click to edit)`}
          >
            {hasImage ? (
              <img 
                // @ts-ignore
                src={`local-media://${server.imageUrl}`} 
                alt={server.name} 
                className="w-full h-full object-cover"
              />
            ) : (
              server.name.charAt(0).toUpperCase()
            )}
          </div>
        );
      })}
      
      <div className="shrink-0 w-8 h-[2px] bg-[#2B2D31] rounded my-2"></div>
      
      <div 
        onClick={() => setIsCreatingServer(true)}
        className="shrink-0 w-12 h-12 rounded-[24px] bg-[#313338] text-green-500 hover:bg-green-500 hover:text-white flex items-center justify-center text-2xl cursor-pointer transition-all duration-200 hover:rounded-xl"
        title="Add a Folder"
      >
        +
      </div>

      {/* --- CLEAN MODALS --- */}
      {isCreatingServer && (
        <div onClick={() => setIsCreatingServer(false)} className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="bg-[#313338] p-6 rounded-lg shadow-2xl w-96 text-center animate-in zoom-in-95 duration-200">
            <h2 className="text-white text-2xl font-bold mb-2">Create Your Server</h2>
            <div className="text-left mt-6">
              <label className="text-xs font-bold text-gray-300 uppercase mb-2 block">Server Name</label>
              <input 
                autoFocus
                type="text"
                value={newServerName}
                onChange={(e) => setNewServerName(e.target.value)}
                onKeyDown={confirmCreateServer}
                className="w-full bg-[#1E1F22] text-gray-200 p-2 rounded outline-none border-none focus:ring-2 focus:ring-[#5865F2] transition-all"
                placeholder="My Awesome Server"
              />
            </div>
            <button onClick={() => setIsCreatingServer(false)} className="mt-4 text-xs text-gray-400 hover:text-white underline">Cancel</button>
          </div>
        </div>
      )}

      {editingServer && (
        <div onClick={() => setEditingServer(null)} className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center backdrop-blur-sm">
          <div onClick={(e) => e.stopPropagation()} className="bg-[#313338] p-6 rounded-lg shadow-2xl w-96 text-center animate-in zoom-in-95 duration-200">
            <h2 className="text-white text-2xl font-bold mb-4">Server Settings</h2>
            
            <div className="flex flex-col items-center mb-6">
              <div 
                onClick={handleSelectImage}
                className="w-24 h-24 rounded-full bg-[#1E1F22] flex items-center justify-center cursor-pointer overflow-hidden border-2 border-dashed border-gray-500 hover:border-[#5865F2] transition-colors group relative"
              >
                {editImage ? (
                  <>
                    <img src={`local-media://${editImage}`} alt="Server" className="w-full h-full object-cover group-hover:brightness-50 transition-all" />
                    <span className="absolute text-white font-bold opacity-0 group-hover:opacity-100 transition-opacity">Change</span>
                  </>
                ) : (
                  <span className="text-gray-400 text-xs font-semibold">Upload Image</span>
                )}
              </div>
              {editImage && (
                <button onClick={() => setEditImage('')} className="text-xs text-red-400 hover:text-red-300 mt-2 font-medium">
                  Remove Image
                </button>
              )}
            </div>

            <div className="text-left mt-2">
              <label className="text-xs font-bold text-gray-300 uppercase mb-2 block">Server Name</label>
              <input 
                autoFocus
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && saveServerEdit()}
                className="w-full bg-[#1E1F22] text-gray-200 p-2 rounded outline-none border-none focus:ring-2 focus:ring-[#5865F2] transition-all"
              />
            </div>
            
            <div className="flex justify-between mt-8">
              <button onClick={() => handleDeleteServer(editingServer.id)} className="text-sm bg-red-500/10 text-red-400 px-4 py-2 rounded hover:bg-red-500 hover:text-white transition-colors font-medium">
                Delete Server
              </button>
              <div className="space-x-3">
                <button onClick={() => setEditingServer(null)} className="text-sm text-gray-400 hover:text-white transition-colors font-medium">Cancel</button>
                <button onClick={saveServerEdit} className="text-sm bg-[#5865F2] text-white px-5 py-2 rounded hover:bg-[#4752C4] transition-colors font-medium shadow-lg">Save</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}