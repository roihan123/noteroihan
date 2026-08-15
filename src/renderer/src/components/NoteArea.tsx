import { useState, useRef, useEffect } from 'react';
import { Channel, Note, ThemeProps } from '../types';
import iconEdit from '../assets/icon-edit.png';
import iconDelete from '../assets/icon-delete.png';
import iconSearch from '../assets/icon-search.png';

interface Props {
  theme: ThemeProps;
  activeChannel: Channel;
  accentColor: string;
}

export default function NoteArea({ theme, activeChannel, accentColor }: Props) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load existing notes for this specific channel ONLY once when mounted
  useEffect(() => {
    const initNotes = async () => {
      try {
        // Ensure your Electron API has a method to fetch existing notes by channel!
        if (window.api.getNotes) {
            const existingNotes = await window.api.getNotes(activeChannel.id);
            setNotes(existingNotes);
        }
      } catch (error) {
        console.error("Failed to load notes:", error);
      }
    };
    initNotes();
  }, []);

  // DERIVED STATE: Automatically calculates without needing useEffect!
  const filteredNotes = notes.filter(note => {
    if (searchQuery.trim() === '') return true;
    return note.content.toLowerCase().includes(searchQuery.toLowerCase());
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [filteredNotes]);

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && inputText.trim() !== '') {
      try {
        const newNote = await window.api.saveNote(activeChannel.id, inputText);
        setNotes((prev) => [...prev, newNote]);
        setInputText('');
      } catch (error) {
        console.error("Failed to save note:", error);
      }
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (e.clipboardData.files.length > 0 || e.clipboardData.types.includes("Files")) {
      try {
        const imagePath = await window.api.pasteImage();
        if (imagePath) setInputText((prev) => prev + (prev ? ' ' : '') + imagePath);
      } catch (error) {
        console.error("Failed to paste image:", error);
      }
    }
  };

  const handleAttachFile = async () => {
    try {
      const filePath = await window.api.selectFile();
      if (filePath) setInputText((prev) => prev + (prev ? ' ' : '') + filePath);
    } catch (error) {
      console.error("Failed to select file:", error);
    }
  };

  const handleDeleteNote = async (id: number) => {
    if (window.confirm("Are you sure you want to delete this note?")) {
      await window.api.deleteNote(id);
      setNotes((prev) => prev.filter(note => note.id !== id));
    }
  };

  const handleSaveEdit = async (id: number) => {
    if (editContent.trim() === '') return;
    await window.api.updateNote(id, editContent);
    setNotes((prev) => prev.map(note => note.id === id ? { ...note, content: editContent, is_edited: true } : note));
    setEditingNoteId(null);
  };

  return (
    <div className={`flex-1 flex flex-col ${theme.bgCol3}`}>
      <div className="h-12 border-b border-gray-800 flex items-center px-4 shadow-sm justify-between flex-shrink-0">
        <div className="flex items-center">
          <span className="text-gray-400 text-2xl mr-2">#</span>
          <span className="font-bold">{activeChannel.name}</span>
        </div>
        <div className="flex items-center bg-[#1E1F22] rounded text-sm px-2 py-1 border border-[#1E1F22] focus-within:border-blue-500 transition-colors shadow-inner">
          <img src={iconSearch} alt="Search" className="w-4 h-4 mr-2 opacity-50" />
          <input 
            type="text" 
            placeholder="Search" 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent outline-none text-gray-200 w-36 placeholder-gray-500"
          />
          {searchQuery && <button onClick={() => setSearchQuery('')} className="text-gray-500 hover:text-gray-300 ml-1 font-bold">×</button>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {filteredNotes.length === 0 ? (
          <div className="text-gray-400 italic text-center mt-10">
            {searchQuery ? "No results found for your search." : "No notes yet. Be the first to type!"}
          </div>
        ) : (
          filteredNotes.map((note) => ( 
            <div key={note.id} className="flex group hover:bg-[#2E3035] p-2 rounded -mx-2 transition-colors relative">
              <div className="w-10 h-10 rounded-full mr-4 flex-shrink-0" style={{ backgroundColor: accentColor }}></div>
              <div className="flex-1">
                <div className="flex items-baseline">
                  <span className="font-bold text-green-400 mr-2">Me</span>
                  <span className="text-xs text-gray-400">
                    {note.timestamp 
                        ? new Date(note.timestamp.replace(' ', 'T') + 'Z').toLocaleString('en-GB', { 
                            hour: '2-digit', 
                            minute: '2-digit', 
                            month: 'short', 
                            day: 'numeric' 
                            }) 
                        : 'Just now'}
                  </span>
                  {note.is_edited ? <span className="text-[10px] text-gray-500 ml-2">(edited)</span> : null}
                </div>
                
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
                  <div className="mt-1">{renderMessageContent(note.content)}</div>
                )}
              </div>

              {editingNoteId !== note.id && (
                <div className="absolute right-2 top-2 hidden group-hover:flex bg-[#1E1F22] rounded shadow-sm border border-gray-800 overflow-hidden">
                  <button onClick={() => { setEditingNoteId(note.id); setEditContent(note.content); }} className="px-2 py-1 text-gray-400 hover:bg-[#2B2D31] hover:text-gray-200 transition-colors">
                    <img src={iconEdit} alt="Edit" className="w-4 h-4 opacity-70 hover:opacity-100 transition-opacity" />
                  </button>
                  <button onClick={() => handleDeleteNote(note.id)} className="px-2 py-1 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors">
                    <img src={iconDelete} alt="Delete" className="w-4 h-4 opacity-70 hover:opacity-100 transition-opacity" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-4">
        <div className="bg-[#383A40] rounded-lg p-3 flex items-center shadow-sm">
          <button onClick={handleAttachFile} className="w-6 h-6 bg-gray-400 hover:bg-gray-200 rounded-full text-[#383A40] font-bold mr-3 flex items-center justify-center cursor-pointer transition-colors">+</button>
          <input 
            type="text" 
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            placeholder={`Message #${activeChannel.name}`} 
            className="bg-transparent border-none outline-none text-gray-200 flex-1 disabled:opacity-50"
          />
        </div>
      </div>
    </div>
  );
}

const AttachmentCard = ({ url }: { url: string }) => {
  // Decode the URL (removes %20 for spaces) and grab just the actual file name
  const decodedUrl = decodeURI(url);
  const fileName = decodedUrl.split('/').pop() || 'Unknown File';

  const isImage = url.match(/\.(jpeg|jpg|gif|png|webp)$/i);
  const isVideo = url.match(/\.(mp4|webm)$/i);
  const isAudio = url.match(/\.(mp3|wav|ogg)$/i);

  if (isImage) {
    return (
      <img 
        src={url} 
        alt="attachment" 
        className="mt-2 max-w-md max-h-80 rounded-lg object-contain bg-[#1E1F22] border border-gray-800 shadow-sm" 
      />
    );
  }

  if (isVideo) {
    return (
      <div className="mt-2 bg-[#2B2D31] p-2 rounded-lg border border-gray-800 w-fit">
        <span className="text-blue-400 text-xs mb-1 block px-1 truncate max-w-md">{fileName}</span>
        <video src={url} controls className="max-w-md rounded bg-black"></video>
      </div>
    );
  }

  if (isAudio) {
    return (
      <div className="mt-2 p-3 bg-[#2B2D31] rounded-lg border border-[#1E1F22] shadow-sm w-fit max-w-md flex flex-col gap-3">
        <div className="flex items-center gap-3">
          {/* Mock File Icon */}
          <div className="w-10 h-10 bg-[#1E1F22] rounded flex items-center justify-center text-blue-400 font-bold shrink-0">
            MP3
          </div>
          <a href={url} target="_blank" rel="noreferrer" className="text-blue-400 hover:underline text-sm font-medium truncate w-64">
            {fileName}
          </a>
        </div>
        {/* We use the native player here, styled to fit the dark theme */}
        <audio src={url} controls className="w-full h-8 outline-none"></audio>
      </div>
    );
  }

  return null;
};

const renderMessageContent = (text: string) => {
  const fileRegex = /(file:\/\/.+?\.(?:jpeg|jpg|gif|png|webp|mp4|webm|mp3|wav|ogg))/gi;
  
  const attachments = text.match(fileRegex) || [];
  
  let cleanText = text.replace(fileRegex, '').trim();

  return (
    <div className="mt-1">
      {cleanText && (
        <div className="text-gray-200 whitespace-pre-wrap break-words">
          {cleanText}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-col gap-2 mt-1">
          {attachments.map((url, index) => (
            <AttachmentCard key={index} url={url} />
          ))}
        </div>
      )}
    </div>
  );
};