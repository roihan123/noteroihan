import { useState, useEffect, useRef } from 'react';
import iconEdit from './assets/icon-edit.png';
import iconDelete from './assets/icon-delete.png';
import iconSettings from './assets/icon-settings.png';
import iconSearch from './assets/icon-search.png';
import statusOnline from './assets/status-online.png';
import statusIdle from './assets/status-idle.png';
import statusDnd from './assets/status-dnd.png';

interface Note {
  id: number;
  channel_id: number;
  content: string;
  timestamp: string;
  is_edited?: boolean;
}

interface Channel {
  id: number;
  server_id: number;
  name: string;
}

interface Server {
  id: number;
  name: string;
}

export default function App() {
  // Hardcoded server ID to 1 for now (we'll make Servers dynamic later)
const [servers, setServers] = useState<Server[]>([]);
const [activeServer, setActiveServer] = useState<Server | null>(null);
const [isCreatingServer, setIsCreatingServer] = useState(false);
const [newServerName, setNewServerName] = useState('');
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [userStatus, setUserStatus] = useState('Online');
  const [channels, setChannels] = useState<Channel[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [inputText, setInputText] = useState('');
  const [isCreatingChannel, setIsCreatingChannel] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [appFontSize, setAppFontSize] = useState(() => localStorage.getItem('appFontSize') || '16px');
  const [accentColor, setAccentColor] = useState(() => localStorage.getItem('accentColor') || '#5865F2');
  const [editingChannelId, setEditingChannelId] = useState<number | null>(null);
  const [editChannelName, setEditChannelName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const filteredNotes = notes.filter(note => {
    if (searchQuery.trim() === '') return true; // Show all if search is empty
    return note.content.toLowerCase().includes(searchQuery.toLowerCase());
  });
  const [appTheme, setAppTheme] = useState(() => localStorage.getItem('appTheme') || 'dark');
  const getThemeClasses = () => {
    if (appTheme === 'black') return 'bg-black text-gray-200';
    if (appTheme === 'light') return 'bg-gray-100 text-gray-900';
   return 'bg-[#313338] text-gray-100'; 
  };
  // Auto-scroll reference
  const messagesEndRef = useRef<HTMLDivElement>(null);
  // Function to smoothly scroll to the bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };
  // Trigger the scroll whenever the notes change (like when you send a message or switch channels)
  useEffect(() => {
    scrollToBottom();
  }, [filteredNotes]);

useEffect(() => {
  localStorage.setItem('appFontSize', appFontSize);
  localStorage.setItem('accentColor', accentColor);
  localStorage.setItem('appTheme', appTheme);
}, [appFontSize, accentColor, appTheme]);

// 1. Fetch servers on load
useEffect(() => {
  const initServers = async () => {
    try {
      const fetchedServers = await window.api.getServers();
      if (fetchedServers.length === 0) {
        // Create a default server if none exist
        const defaultServer = await window.api.createServer('Home');
        setServers([defaultServer]);
        setActiveServer(defaultServer);
      } else {
        setServers(fetchedServers);
        setActiveServer(fetchedServers[0]);
      }
    } catch (error) {
      console.error("Failed to fetch servers:", error);
    }
  };
  initServers();
}, []);

// 2. Fetch channels whenever the active server changes
useEffect(() => {
  const fetchChannels = async () => {
    if (!activeServer) return;
    try {
      const fetchedChannels = await window.api.getChannels(activeServer.id);
      setChannels(fetchedChannels);
      if (fetchedChannels.length > 0) setActiveChannel(fetchedChannels[0]);
      else setActiveChannel(null); // Clear active channel if server has none
    } catch (error) {
      console.error("Failed to fetch channels:", error);
    }
  };
  fetchChannels();
}, [activeServer]);

  // 3. Handle saving a note
  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && inputText.trim() !== '' && activeChannel) {
      try {
        const newNote = await window.api.saveNote(activeChannel.id, inputText);
        setNotes((prev) => [...prev, newNote]);
        setInputText('');
      } catch (error) {
        console.error("Failed to save note:", error);
      }
    }
  };

  // Listen for Ctrl+V paste events
  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    // Check if the pasted data includes files/images
    if (e.clipboardData.files.length > 0 || e.clipboardData.types.includes("Files")) {
      try {
        const imagePath = await window.api.pasteImage();
        if (imagePath) {
          // Instantly attach the image path to your chat box!
          setInputText((prev) => prev + (prev ? ' ' : '') + imagePath);
        }
      } catch (error) {
        console.error("Failed to paste image:", error);
      }
    }
  };

  // 4. Handle creating a new channel (React Native way)
  const confirmCreateChannel = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && newChannelName.trim() !== "") {
      if (!activeChannel) {
        console.error("No active channel selected.");
        return;
      }

      try {
        const formattedName = newChannelName.trim().toLowerCase().replace(/\s+/g, '-');
        const newChannel = await window.api.createChannel(activeChannel.id, formattedName);
        
        setChannels((prev) => [...prev, newChannel]);
        setActiveChannel(newChannel);
        
        // Close the input and reset it
        setIsCreatingChannel(false);
        setNewChannelName('');
      } catch (error) {
        console.error("Failed to create channel:", error);
      }
    } else if (e.key === 'Escape') {
      // Cancel if you press Escape
      setIsCreatingChannel(false);
      setNewChannelName('');
    }
  };

  // 5. Handle opening the file explorer and attaching the path
  const handleAttachFile = async () => {
    try {
      const filePath = await window.api.selectFile();
      if (filePath) {
        // Add the file path to whatever is already typed in the input box
        setInputText((prev) => prev + (prev ? ' ' : '') + filePath);
      }
    } catch (error) {
      console.error("Failed to select file:", error);
    }
  };

  // 6. Handle deleting a note
const handleDeleteNote = async (id: number) => {
  if (window.confirm("Are you sure you want to delete this note?")) {
    try {
      await window.api.deleteNote(id);
      setNotes((prev) => prev.filter(note => note.id !== id));
    } catch (error) {
      console.error("Failed to delete note:", error);
    }
  }
};

// 7. Handle saving an edited note
const handleSaveEdit = async (id: number) => {
  if (editContent.trim() === '') return;
  try {
    await window.api.updateNote(id, editContent);
    setNotes((prev) => prev.map(note => 
      note.id === id ? { ...note, content: editContent, is_edited: true } : note
    ));
    setEditingNoteId(null);
  } catch (error) {
    console.error("Failed to update note:", error);
  }
};

// 8. Handle saving a renamed channel
const handleSaveChannel = async (id: number) => {
  if (editChannelName.trim() === '') return;
  try {
    const formattedName = editChannelName.trim().toLowerCase().replace(/\s+/g, '-');
    await window.api.updateChannel(id, formattedName);
    setChannels((prev) => prev.map(ch => 
      ch.id === id ? { ...ch, name: formattedName } : ch
    ));
    setEditingChannelId(null);
  } catch (error) {
    console.error("Failed to update channel:", error);
  }
};

// 9. Handle deleting a channel
const handleDeleteChannel = async (id: number) => {
  if (window.confirm("Are you sure you want to delete this channel? ALL notes inside will be lost!")) {
    try {
      await window.api.deleteChannel(id);
      setChannels((prev) => prev.filter(ch => ch.id !== id));
      // If we deleted the channel we are currently looking at, unselect it
      if (activeChannel?.id === id) {
        setActiveChannel(null);
        setNotes([]);
      }
    } catch (error) {
      console.error("Failed to delete channel:", error);
    }
  }
};

const confirmCreateServer = async (e: React.KeyboardEvent<HTMLInputElement>) => {
  if (e.key === 'Enter' && newServerName.trim() !== '') {
    try {
      const newServer = await window.api.createServer(newServerName.trim());
      setServers((prev) => [...prev, newServer]);
      setActiveServer(newServer);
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
    <div className={`flex h-screen font-sans relative ${getThemeClasses()}`} style={{ fontSize: appFontSize }}>
      
{/* COLUMN 1: Servers */}
      <div className="w-[72px] bg-[#1E1F22] flex flex-col items-center py-3 space-y-2 overflow-y-auto">
        
        {servers.map((server) => (
          <div 
            key={server.id}
            onClick={() => setActiveServer(server)}
            className={`w-12 h-12 rounded-[24px] flex items-center justify-center font-bold cursor-pointer transition-all duration-200 ${
              activeServer?.id === server.id 
                ? 'rounded-xl text-white' 
                : 'bg-[#313338] text-gray-400 hover:text-white hover:rounded-xl'
            }`}
            style={{ backgroundColor: activeServer?.id === server.id ? accentColor : undefined }}
            title={server.name}
          >
            {server.name.charAt(0).toUpperCase()}
          </div>
        ))}
        
        <div className="w-8 h-[2px] bg-[#2B2D31] rounded my-2"></div>
        
        {/* Add Server Button */}
        <div 
          onClick={() => setIsCreatingServer(true)}
          className="w-12 h-12 rounded-[24px] bg-[#313338] text-green-500 hover:bg-green-500 hover:text-white flex items-center justify-center text-2xl cursor-pointer transition-all duration-200 hover:rounded-xl"
          title="Add a Folder"
        >
          +
        </div>
      </div>

      {/* NEW SERVER POP-UP OVERLAY */}
      {isCreatingServer && (
        <div className="absolute inset-0 bg-black/70 z-50 flex items-center justify-center">
          <div className="bg-[#313338] p-6 rounded-lg shadow-xl w-96 text-center animate-in zoom-in-95">
            <h2 className="text-white text-2xl font-bold mb-2">Create Your Server</h2>
            <p className="text-gray-400 text-sm mb-6">Give your new folder a name. You can use this to separate school, gaming, or personal notes.</p>
            <div className="text-left">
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
            <p className="text-gray-500 text-xs mt-4">Press <span className="font-bold">Enter</span> to create, or <span className="font-bold">Escape</span> to cancel.</p>
          </div>
        </div>
      )}

      {/* COLUMN 2: Channels */}
      <div className="w-60 bg-[#2B2D31] flex flex-col border-r border-gray-800">
        <div className="h-12 border-b border-gray-900 flex items-center px-4 font-bold shadow-sm justify-between">
          <span>My Server</span>
          {/* Change the onClick here to open the input box */}
          <button onClick={() => setIsCreatingChannel(true)} className="text-gray-400 hover:text-white font-bold text-xl">+</button>
        </div>
        <div className="p-2 flex-1 overflow-y-auto">
          
          {/* New Channel Input Box (Appears when isCreatingChannel is true) */}
          {isCreatingChannel && (
            <div className="px-2 py-1 mb-1 flex items-center bg-[#1E1F22] rounded shadow-inner border border-gray-900">
              <span className="text-gray-500 text-xl mr-2">#</span>
              <input 
                autoFocus
                type="text" 
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                onKeyDown={confirmCreateChannel}
                onBlur={() => setIsCreatingChannel(false)} // Closes if you click away
                className="bg-transparent text-gray-200 outline-none w-full text-sm"
                placeholder="new-channel"
              />
            </div>
          )}

{/* Your List of Channels */}
          {channels.map((channel) => (
            <div 
              key={channel.id}
              onClick={() => setActiveChannel(channel)}
              className={`group px-2 py-1.5 rounded cursor-pointer mb-1 flex items-center justify-between transition-all duration-200 ${
                activeChannel?.id === channel.id 
                  ? 'bg-gray-700/60 text-gray-100 translate-x-1' 
                  : 'text-gray-400 hover:bg-gray-700/30 hover:text-gray-200 hover:translate-x-1'
              }`}
            >
              {/* Toggle between normal view and edit input */}
              {editingChannelId === channel.id ? (
                <div className="flex items-center w-full">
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
                  
                  {/* Hover Actions Menu */}
                  <div className="hidden group-hover:flex items-center space-x-1 bg-[#2B2D31] pl-1 rounded">
                    <button 
                      onClick={(e) => { e.stopPropagation(); setEditingChannelId(channel.id); setEditChannelName(channel.name); }} 
                      className="text-gray-400 hover:text-gray-200 transition-colors" 
                      title="Edit Channel"
                    >
                    <img src={iconEdit} alt="Edit" className="w-4 h-4 opacity-70 hover:opacity-100 transition-opacity" />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleDeleteChannel(channel.id); }} 
                      className="text-red-400 hover:text-red-500 transition-colors" 
                      title="Delete Channel"
                    >
                    <img src={iconDelete} alt="Delete" className="w-4 h-4 opacity-70 hover:opacity-100 transition-opacity" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}

{/* PROFILE BAR & POP-UP MENU */}
        <div className="relative mt-auto">
          
          {/* The Pop-up Menu */}
          {isProfileMenuOpen && (
            <div className="absolute bottom-16 left-2 w-56 bg-[#111214] rounded-lg shadow-2xl border border-[#1E1F22] p-2 z-50 transform origin-bottom-left transition-all duration-200 animate-in fade-in zoom-in-95">
              <div className="px-2 py-1.5 text-xs font-bold text-gray-400 uppercase tracking-wider">Noteroihan User</div>
              <div className="mt-1 space-y-1">
                <div 
                  onClick={() => { setUserStatus('Online'); setIsProfileMenuOpen(false); }}
                  className="px-2 py-1.5 text-gray-300 hover:bg-[#5865F2] hover:text-white rounded cursor-pointer transition-colors flex items-center group"
                >
                <img src={statusOnline} alt="Online" className="w-3 h-3 mr-2 group-hover:brightness-125" /> Online
                </div>
                <div 
                  onClick={() => { setUserStatus('Idle'); setIsProfileMenuOpen(false); }}
                  className="px-2 py-1.5 text-gray-300 hover:bg-[#5865F2] hover:text-white rounded cursor-pointer transition-colors flex items-center group"
                >
                <img src={statusIdle} alt="Idle" className="w-3 h-3 mr-2 group-hover:brightness-125" /> Idle
                </div>
                <div 
                  onClick={() => { setUserStatus('Do Not Disturb'); setIsProfileMenuOpen(false); }}
                  className="px-2 py-1.5 text-gray-300 hover:bg-[#5865F2] hover:text-white rounded cursor-pointer transition-colors flex items-center group"
                >
                 <img src={statusDnd} alt="DND" className="w-3 h-3 mr-2 group-hover:brightness-125" /> Do Not Disturb
                </div>
                <div className="h-px bg-[#2B2D31] my-1"></div>
                <div 
                  onClick={() => { setIsProfileMenuOpen(false); setIsSettingsOpen(true); }}
                  className="px-2 py-1.5 text-gray-300 hover:bg-gray-700 hover:text-white rounded cursor-pointer transition-colors"
                >
                 <img src={iconSettings} alt="Settings" className="w-4 h-4 mr-2 opacity-70 group-hover:opacity-100" /> App Settings
                </div>
              </div>
            </div>
          )}

          {/* The Profile Bar (Clickable) */}
          <div className="h-14 bg-[#232428] flex items-center px-2 shadow-inner group">
            {/* Clickable Profile Area with hover effect */}
            <div 
              onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
              className="flex-1 flex items-center p-1 -ml-1 rounded hover:bg-gray-700/50 cursor-pointer transition-colors"
            >
              <div className="relative w-8 h-8 mr-2">
                <div className="w-full h-full rounded-full transition-transform duration-200 group-hover:scale-105" style={{ backgroundColor: accentColor }}></div>
                {/* Tiny status indicator dot */}
                <div className={`absolute -bottom-1 -right-1 w-4 h-4 border-2 border-[#232428] rounded-full ${userStatus === 'Online' ? 'bg-green-500' : userStatus === 'Idle' ? 'bg-yellow-500' : 'bg-red-500'}`}></div>
              </div>
              <div className="flex-1 flex flex-col">
                <span className="text-sm font-bold text-gray-200 leading-tight">My Profile</span>
                <span className="text-[11px] text-gray-400 leading-tight">{userStatus}</span>
              </div>
            </div>
            
            {/* Settings Button with rotation animation */}
            <button 
              onClick={() => setIsSettingsOpen(true)}
              className="w-8 h-8 rounded text-gray-400 hover:bg-gray-700/50 hover:text-gray-200 flex items-center justify-center transition-all duration-200 hover:rotate-90"
              title="User Settings"
            >
            <img src={iconSettings} alt="Settings" className="w-5 h-5 opacity-70" />
            </button>
          </div>
        </div>
        </div>
      </div>

      {/* COLUMN 3: Notes & Input */}
      <div className="flex-1 flex flex-col bg-[#313338]">
{/* Header */}
        <div className="h-12 border-b border-gray-800 flex items-center px-4 shadow-sm justify-between flex-shrink-0">
          <div className="flex items-center">
            {activeChannel ? (
              <>
                <span className="text-gray-400 text-2xl mr-2">#</span>
                <span className="font-bold">{activeChannel.name}</span>
              </>
            ) : (
              <span className="text-gray-400 font-bold">No channel selected</span>
            )}
          </div>

          {/* Search Bar */}
          {activeChannel && (
            <div className="flex items-center bg-[#1E1F22] rounded text-sm px-2 py-1 border border-[#1E1F22] focus-within:border-blue-500 transition-colors shadow-inner">
              <img src={iconSearch} alt="Search" className="w-4 h-4 mr-2 opacity-50" />
              <input 
                type="text" 
                placeholder="Search" 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent outline-none text-gray-200 w-36 placeholder-gray-500"
              />
              {/* Clear Search Button */}
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')} 
                  className="text-gray-500 hover:text-gray-300 ml-1 font-bold"
                >
                  ×
                </button>
              )}
            </div>
          )}
        </div>

        {/* Notes Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {filteredNotes.length === 0 ? (
            <div className="text-gray-400 italic text-center mt-10">
              {searchQuery ? "No results found for your search." : (activeChannel ? "No notes yet. Be the first to type!" : "Create or select a channel to start taking notes.")}
            </div>
          ) : (
            filteredNotes.map((note) => ( 
              <div key={note.id} className="flex group hover:bg-[#2E3035] p-2 rounded -mx-2 transition-colors relative">
                <div className="w-10 h-10 rounded-full mr-4 flex-shrink-0" style={{ backgroundColor: accentColor }}></div>
                <div className="flex-1">
                  <div className="flex items-baseline">
                    <span className="font-bold text-green-400 mr-2">Me</span>
                    <span className="text-xs text-gray-400">
                      {new Date(note.timestamp.replace(' ', 'T') + 'Z').toLocaleString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}
                    </span>
                    {note.is_edited && <span className="text-[10px] text-gray-500 ml-2">(edited)</span>}
                  </div>
                  
                  {/* Toggle between normal text and edit input */}
                  {editingNoteId === note.id ? (
                    <div className="mt-1">
                      <input 
                        autoFocus
                        type="text"
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveEdit(note.id);
                          if (e.key === 'Escape') setEditingNoteId(null);
                        }}
                        className="w-full bg-[#383A40] text-gray-200 p-2 rounded outline-none border border-blue-500"
                      />
                      <div className="text-xs text-gray-400 mt-1">
                        escape to <span className="text-blue-400 cursor-pointer" onClick={() => setEditingNoteId(null)}>cancel</span> • enter to <span className="text-blue-400 cursor-pointer" onClick={() => handleSaveEdit(note.id)}>save</span>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1">
                      {renderMessageContent(note.content)}
                    </div>
                  )}

                </div>

                {/* Hover Actions Menu */}
                {editingNoteId !== note.id && (
                  <div className="absolute right-2 top-2 hidden group-hover:flex bg-[#1E1F22] rounded shadow-sm border border-gray-800 overflow-hidden">
                    <button 
                      onClick={() => { setEditingNoteId(note.id); setEditContent(note.content); }}
                      className="px-2 py-1 text-gray-400 hover:bg-[#2B2D31] hover:text-gray-200 transition-colors"
                      title="Edit"
                    >
                    <img src={iconEdit} alt="Edit" className="w-4 h-4 opacity-70 hover:opacity-100 transition-opacity" />
                    </button>
                    <button 
                      onClick={() => handleDeleteNote(note.id)}
                      className="px-2 py-1 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors"
                      title="Delete"
                    >
                    <img src={iconDelete} alt="Delete" className="w-4 h-4 opacity-70 hover:opacity-100 transition-opacity" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
          <div ref={messagesEndRef} /> {/* This div is used to scroll to the bottom */}
        </div>

        {/* Input Box */}
        <div className="p-4">
          <div className="bg-[#383A40] rounded-lg p-3 flex items-center shadow-sm">
            {/* Added onClick={handleAttachFile} and cursor-pointer here */}
            <button 
              onClick={handleAttachFile}
              className="w-6 h-6 bg-gray-400 hover:bg-gray-200 rounded-full text-[#383A40] font-bold mr-3 flex items-center justify-center cursor-pointer transition-colors"
            >
              +
            </button>
            <input 
              type="text" 
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              disabled={!activeChannel}
              placeholder={activeChannel ? `Message #${activeChannel.name}` : 'Select a channel first'} 
              className="bg-transparent border-none outline-none text-gray-200 flex-1 disabled:opacity-50"
            />
          </div>
        </div>
      </div>


          {/* SETTINGS MODAL OVERLAY */}
      {isSettingsOpen && (
        <div className="absolute inset-0 bg-[#313338] z-50 flex">
          {/* Settings Sidebar */}
          <div className="w-1/3 bg-[#2B2D31] flex flex-col items-end py-10 pr-6">
            <h3 className="text-gray-400 font-bold text-xs uppercase mb-2 mr-10">User Settings</h3>
            <div className="bg-gray-700/50 text-gray-200 px-3 py-1.5 rounded cursor-pointer mr-2">
              Appearance
            </div>
          </div>
          
          {/* Settings Content */}
          <div className="flex-1 py-10 pl-10 pr-40 relative">
            <h2 className="text-white text-xl font-bold mb-6">Appearance</h2>
            
            {/* Close Button */}
            <button 
              onClick={() => setIsSettingsOpen(false)}
              className="absolute top-10 right-10 w-8 h-8 border-2 border-gray-400 rounded-full text-gray-400 hover:bg-gray-400 hover:text-[#313338] flex items-center justify-center font-bold transition-colors"
            >
              X
            </button>

            {/* Font Size Setting */}
            <div className="mb-8 border-b border-gray-700 pb-8">
              <h3 className="text-gray-300 font-bold mb-2">Chat Font Size</h3>
              <p className="text-gray-400 text-sm mb-4">Scales the size of text in your notes.</p>
              <select 
                value={appFontSize} 
                onChange={(e) => setAppFontSize(e.target.value)}
                className="bg-[#1E1F22] text-gray-200 p-2 rounded outline-none border border-gray-900 w-64"
              >
                <option value="12px">Small (12px)</option>
                <option value="16px">Medium / Default (16px)</option>
                <option value="20px">Large (20px)</option>
                <option value="24px">Extra Large (24px)</option>
              </select>
            </div>

            {/* Theme Setting */}
            <div className="mb-8 border-b border-gray-700 pb-8">
              <h3 className="text-gray-300 font-bold mb-2">App Theme</h3>
              <p className="text-gray-400 text-sm mb-4">Change the background color of the app.</p>
              <select 
                value={appTheme} 
                onChange={(e) => setAppTheme(e.target.value)}
                className="bg-[#1E1F22] text-gray-200 p-2 rounded outline-none border border-gray-900 w-64"
              >
                <option value="dark">Dark (Discord Default)</option>
                <option value="black">AMOLED Black</option>
                <option value="light">Light Mode</option>
              </select>
            </div>

            {/* Theme / Accent Color Setting */}
            <div>
              <h3 className="text-gray-300 font-bold mb-2">Theme Accent Color</h3>
              <p className="text-gray-400 text-sm mb-4">Changes the main highlight color of Noteroihan.</p>
              <div className="flex space-x-3">
                {['#5865F2', '#23A559', '#F23F42', '#FEE75C', '#EB459E'].map(color => (
                  <div 
                    key={color}
                    onClick={() => setAccentColor(color)}
                    className={`w-10 h-10 rounded-full cursor-pointer border-4 transition-all ${accentColor === color ? 'border-white scale-110' : 'border-transparent hover:scale-105'}`}
                    style={{ backgroundColor: color }}
                  ></div>
                ))}
              </div>
            </div>
          </div>

          
        </div>
      )}
    </div>
  );
}

// Helper function to detect links and render media previews
const renderMessageContent = (text: string) => {
  // Regex to find web URLs and local file paths
  const urlRegex = /(https?:\/\/[^\s]+|file:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);

  return (
    <div className="text-gray-200 mt-1">
      {parts.map((part, index) => {
        if (part.match(urlRegex)) {
          // Check if the link is an image
          if (part.match(/\.(jpeg|jpg|gif|png|webp)$/i)) {
            return (
              <div key={index} className="mt-2">
                <a href={part} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline text-sm mb-1 block">{part}</a>
                <img src={part} alt="attachment" className="max-w-md max-h-80 rounded-lg object-contain bg-[#1E1F22] border border-gray-800" />
              </div>
            );
          }
          // Check if the link is a VIDEO
          if (part.match(/\.(mp4|webm)$/i)) {
            return (
              <div key={index} className="mt-2">
                <a href={part} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline text-sm mb-1 block">{part}</a>
                <video src={part} controls className="max-w-md rounded-lg bg-black border border-gray-800"></video>
              </div>
            );
          }
          // Check if the link is AUDIO
          if (part.match(/\.(mp3|wav|ogg)$/i)) {
            return (
              <div key={index} className="mt-2 p-3 bg-[#2B2D31] rounded-lg border border-gray-800 inline-block">
                <a href={part} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline text-sm mb-2 block">{part}</a>
                <audio src={part} controls className="h-10"></audio>
              </div>
            );
          }
          // If it's just a normal link, make it clickable
          return (
            <a key={index} href={part} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline">
              {part}
            </a>
          );
        }
        // Return normal text
        return <span key={index}>{part}</span>;
      })}
    </div>
  );
};