import { useState, useEffect } from 'react';

interface Note {
  id: number;
  channel_id: number;
  content: string;
  timestamp: string;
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

  // 4. Handle creating a new channel
  const handleCreateChannel = async () => {
    const channelName = prompt("Enter new channel name:");
    if (channelName && channelName.trim() !== "") {
      try {
        const newChannel = await window.api.createChannel(activeServerId, channelName.trim().toLowerCase().replace(/\s+/g, '-'));
        setChannels((prev) => [...prev, newChannel]);
        setActiveChannel(newChannel);
      } catch (error) {
        console.error("Failed to create channel:", error);
      }
    }
  };

  return (
    <div className="flex h-screen bg-[#313338] text-gray-100 font-sans">
      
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
          <button onClick={handleCreateChannel} className="text-gray-400 hover:text-white font-bold text-xl">+</button>
        </div>
        <div className="p-2 flex-1 overflow-y-auto">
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
              <div key={note.id} className="flex group hover:bg-[#2E3035] p-2 rounded -mx-2 transition-colors">
                <div className="w-10 h-10 bg-[#5865F2] rounded-full mr-4 flex-shrink-0"></div>
                <div>
                  <div className="flex items-baseline">
                    <span className="font-bold text-green-400 mr-2">Me</span>
                    <span className="text-xs text-gray-400">
                      {new Date(note.timestamp).toLocaleString([], { hour: '2-digit', minute: '2-digit', month: 'short', day: 'numeric' })}
                    </span>
                  </div>
                  {renderMessageContent(note.content)}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Input Box */}
        <div className="p-4">
          <div className="bg-[#383A40] rounded-lg p-3 flex items-center">
            <button className="w-6 h-6 bg-gray-400 rounded-full text-[#383A40] font-bold mr-3 flex items-center justify-center">+</button>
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