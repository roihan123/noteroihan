import { useState, useEffect } from 'react';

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

export default function App() {
  // Hardcoded server ID to 1 for now (we'll make Servers dynamic later)
  const [activeServerId] = useState<number>(1);
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  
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

  useEffect(() => {
    localStorage.setItem('appFontSize', appFontSize);
    localStorage.setItem('accentColor', accentColor);
  }, [appFontSize, accentColor]);

  // 1. Fetch channels when the app loads
  useEffect(() => {
    const fetchChannels = async () => {
      try {
        const fetchedChannels = await window.api.getChannels(activeServerId);
        setChannels(fetchedChannels);
        // Automatically select the first channel if it exists
        if (fetchedChannels.length > 0) {
          setActiveChannel(fetchedChannels[0]);
        }
      } catch (error) {
        console.error("Failed to fetch channels:", error);
      }
    };
    fetchChannels();
  }, [activeServerId]);

  // 2. Fetch notes whenever the active channel changes
  useEffect(() => {
    const fetchNotes = async () => {
      if (!activeChannel) return;
      try {
        const fetchedNotes = await window.api.getNotes(activeChannel.id);
        setNotes(fetchedNotes);
      } catch (error) {
        console.error("Failed to fetch notes:", error);
      }
    };
    fetchNotes();
  }, [activeChannel]);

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

  // 4. Handle creating a new channel (React Native way)
  const confirmCreateChannel = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && newChannelName.trim() !== "") {
      try {
        const formattedName = newChannelName.trim().toLowerCase().replace(/\s+/g, '-');
        const newChannel = await window.api.createChannel(activeServerId, formattedName);
        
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

  return (
    <div className="flex h-screen bg-[#313338] text-gray-100 font-sans relative" style={{ fontSize: appFontSize }}>
      
      {/* COLUMN 1: Servers */}
      <div className="w-[72px] bg-[#1E1F22] flex flex-col items-center py-3">
        <div className="w-12 h-12 bg-[#5865F2] rounded-2xl flex items-center justify-center font-bold cursor-pointer">
          H
        </div>
      </div>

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
              className={`px-2 py-1 rounded cursor-pointer mb-1 flex items-center transition-colors ${
                activeChannel?.id === channel.id 
                  ? 'bg-gray-700/60 text-gray-100' 
                  : 'text-gray-400 hover:bg-gray-700/30 hover:text-gray-200'
              }`}
            >
              <span className="text-gray-400 text-xl mr-2">#</span> {channel.name}
            </div>
          ))}

          <div className="h-14 bg-[#232428] mt-auto flex items-center px-2 shadow-inner">
       <div className="w-8 h-8 rounded-full mr-2" style={{ backgroundColor: accentColor }}></div>
       <div className="flex-1 flex flex-col">
         <span className="text-sm font-bold text-gray-200 leading-tight">My Profile</span>
         <span className="text-xs text-gray-400 leading-tight">Online</span>
       </div>
       <button 
         onClick={() => setIsSettingsOpen(true)}
         className="w-8 h-8 rounded text-gray-400 hover:bg-gray-700/50 hover:text-gray-200 flex items-center justify-center transition-colors"
         title="User Settings"
       >
         ⚙️
       </button>
     </div>


        </div>

          

      </div>

      {/* COLUMN 3: Notes & Input */}
      <div className="flex-1 flex flex-col bg-[#313338]">
        {/* Header */}
        <div className="h-12 border-b border-gray-800 flex items-center px-4 shadow-sm">
          {activeChannel ? (
            <>
              <span className="text-gray-400 text-2xl mr-2">#</span>
              <span className="font-bold">{activeChannel.name}</span>
            </>
          ) : (
            <span className="text-gray-400 font-bold">No channel selected</span>
          )}
        </div>

        {/* Notes Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {notes.length === 0 ? (
            <div className="text-gray-400 italic text-center mt-10">
              {activeChannel ? "No notes yet. Be the first to type!" : "Create or select a channel to start taking notes."}
            </div>
          ) : ( 
            notes.map((note) => (
              <div key={note.id} className="flex group hover:bg-[#2E3035] p-2 rounded -mx-2 transition-colors relative">
                <div className="w-10 h-10 rounded-full mr-4 flex-shrink-0" style={{ backgroundColor: accentColor }}></div>
                <div className="flex-1">
                  <div className="flex items-baseline">
                    <span className="font-bold text-green-400 mr-2">Me</span>
                    <span className="text-xs text-gray-400">
                      {new Date(note.timestamp).toLocaleString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}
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
                      ✏️
                    </button>
                    <button 
                      onClick={() => handleDeleteNote(note.id)}
                      className="px-2 py-1 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors"
                      title="Delete"
                    >
                      🗑️
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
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
                <img src={part} alt="attachment" className="max-w-md max-h-80 rounded-lg object-contain bg-gray-900 border border-gray-700" />
              </div>
            );
          }
          // Check if the link is a video or audio
          if (part.match(/\.(mp4|webm|ogg|mp3|wav)$/i)) {
            return (
              <div key={index} className="mt-2">
                <a href={part} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline text-sm mb-1 block">{part}</a>
                <video src={part} controls className="max-w-md rounded-lg bg-black border border-gray-700"></video>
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