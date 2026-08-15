import { useState, useEffect } from 'react';
import { Channel, Server, ThemeProps } from '../types';
import iconEdit from '../assets/icon-edit.png';
import iconDelete from '../assets/icon-delete.png';
import ProfileBar from './ProfileBar';

interface Props {
  theme: ThemeProps;
  activeServer: Server;
  activeChannelId?: number;
  onSelectChannel: (channel: Channel | null) => void;
  accentColor: string;
  onOpenSettings: () => void;
}

export default function ChannelSidebar({ theme, activeServer, activeChannelId, onSelectChannel, accentColor, onOpenSettings }: Props) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [isCreatingChannel, setIsCreatingChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [editingChannelId, setEditingChannelId] = useState<number | null>(null);
  const [editChannelName, setEditChannelName] = useState('');

  // Because the component remounts entirely when the server changes, 
  // we can safely use an empty dependency array here.
  useEffect(() => {
    const fetchChannels = async () => {
      try {
        const fetchedChannels = await window.api.getChannels(activeServer.id);
        setChannels(fetchedChannels);
        if (fetchedChannels.length > 0) onSelectChannel(fetchedChannels[0]);
        else onSelectChannel(null); 
      } catch (error) {
        console.error("Failed to fetch channels:", error);
      }
    };
    fetchChannels();
  }, []);

  const confirmCreateChannel = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && newChannelName.trim() !== "") {
      try {
        const formattedName = newChannelName.trim().toLowerCase().replace(/\s+/g, '-');
        const newChannel = await window.api.createChannel(activeServer.id, formattedName);
        setChannels((prev) => [...prev, newChannel]);
        onSelectChannel(newChannel);
        setIsCreatingChannel(false);
        setNewChannelName('');
      } catch (error) {
        console.error("Failed to create channel:", error);
      }
    } else if (e.key === 'Escape') {
      setIsCreatingChannel(false);
      setNewChannelName('');
    }
  };

    const handleSaveChannel = async (id: number) => {
        // If empty, just cancel the edit and close the box!
        if (editChannelName.trim() === '') {
        setEditingChannelId(null);
        return; 
        }
        
        try {
        const formattedName = editChannelName.trim().toLowerCase().replace(/\s+/g, '-');
        await window.api.updateChannel(id, formattedName);
        setChannels((prev) => prev.map(ch => ch.id === id ? { ...ch, name: formattedName } : ch));
        setEditingChannelId(null);
        } catch (error) {
        console.error("Failed to update channel:", error);
        }
    };

  const handleDeleteChannel = async (id: number) => {
    if (window.confirm("Are you sure you want to delete this channel? ALL notes inside will be lost!")) {
      try {
        await window.api.deleteChannel(id);
        setChannels((prev) => prev.filter(ch => ch.id !== id));
        if (activeChannelId === id) onSelectChannel(null);
      } catch (error) {
        console.error("Failed to delete channel:", error);
      }
    }
  };

  return (
    <div className={`w-60 flex flex-col border-r border-gray-800 h-screen ${theme.bgCol2}`}>
      <div className="h-12 border-b border-gray-900 flex items-center px-4 font-bold shadow-sm justify-between shrink-0">
        <span className={`${theme.textColor}`}>{activeServer.name}</span>
        <button onClick={() => setIsCreatingChannel(true)} className="text-gray-400 hover:text-white font-bold text-xl">+</button>
      </div>

      <div className="p-2 flex-1 overflow-y-auto min-h-0">
        {isCreatingChannel && (
          <div className="px-2 py-1 mb-1 flex items-center bg-[#1E1F22] rounded shadow-inner border border-gray-900">
            <span className="text-gray-500 text-xl mr-2">#</span>
            <input 
              autoFocus
              type="text" 
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              onKeyDown={confirmCreateChannel}
              onBlur={() => setIsCreatingChannel(false)}
              className="bg-transparent text-gray-200 outline-none w-full text-sm"
              placeholder="new-channel"
            />
          </div>
        )}

        {channels.map((channel) => (
          <div 
            key={channel.id}
            // FIX: Only trigger channel selection if we are NOT editing it
            onClick={() => {
              if (editingChannelId !== channel.id) onSelectChannel(channel);
            }}
            className={`group px-2 py-1.5 rounded cursor-pointer mb-1 flex items-center justify-between transition-all duration-200 ${
              activeChannelId === channel.id 
                ? 'bg-gray-700/60 text-gray-100 translate-x-1' 
                : 'text-gray-400 hover:bg-gray-700/30 hover:text-gray-200 hover:translate-x-1'
            }`}
          >
            {editingChannelId === channel.id ? (
              // FIX: Add stopPropagation here so clicks don't bubble up
              <div className="flex items-center w-full" onClick={(e) => e.stopPropagation()}>
                <span className="text-gray-500 text-xl mr-2">#</span>
                <input
                  autoFocus
                  type="text"
                  value={editChannelName}
                  onChange={(e) => setEditChannelName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveChannel(channel.id);
                    if (e.key === 'Escape') setEditingChannelId(null);
                  }}
                  onBlur={() => setEditingChannelId(null)}
                  className="bg-[#1E1F22] text-gray-200 outline-none w-full text-sm px-1 rounded border border-blue-500"
                />
              </div>
            ) : (
              <>
                <div className="flex items-center overflow-hidden">
                  <span className="text-gray-400 text-xl mr-2 flex-shrink-0">#</span> 
                  <span className="truncate">{channel.name}</span>
                </div>
                
                <div className="hidden group-hover:flex items-center space-x-1 pl-1 rounded">
                  <button 
                    onClick={(e) => { e.stopPropagation(); setEditingChannelId(channel.id); setEditChannelName(channel.name); }} 
                    className="opacity-70 hover:opacity-100 transition-opacity" 
                  >
                    <img src={iconEdit} alt="Edit" className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={(e) => { e.stopPropagation(); handleDeleteChannel(channel.id); }} 
                    className="opacity-70 hover:opacity-100 transition-opacity" 
                  >
                    <img src={iconDelete} alt="Delete" className="w-4 h-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>
      
      {/* Profile Bar extracted into its own component for cleanliness */}
      <ProfileBar theme={theme} accentColor={accentColor} onOpenSettings={onOpenSettings} />
    </div>
  );
}