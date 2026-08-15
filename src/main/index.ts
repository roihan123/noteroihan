import { app, shell, BrowserWindow, ipcMain, dialog, clipboard} from 'electron';
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import './database';
import db from './database';
import fs from 'fs';
import path from 'path';


function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    title: 'Noteroihan',
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      webSecurity: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {

  // 1. Listen for saving a note
ipcMain.handle('save-note', async (_event, channelId: number, content: string) => {
    return new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO notes (channel_id, content, timestamp) VALUES (?, ?, datetime('now'))`,
        [channelId, content],
        function (err) {
          if (err) reject(err);
          else {
            // Fetch the newly created row to guarantee we have the exact SQLite timestamp
            db.get(`SELECT * FROM notes WHERE id = ?`, [this.lastID], (err, row) => {
              if (err) reject(err);
              else resolve(row);
            });
          }
        }
      );
    });
  });

  // 2. Listen for fetching notes
  ipcMain.handle('get-notes', async (_event, channelId: number) => {
    return new Promise((resolve, reject) => {
      db.all(
        `SELECT * FROM notes WHERE channel_id = ? ORDER BY timestamp ASC`,
        [channelId],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  });

  // 3. Listen for fetching channels for a specific server
  ipcMain.handle('get-channels', async (_event, serverId: number) => {
    return new Promise((resolve, reject) => {
      db.all(
        `SELECT * FROM channels WHERE server_id = ?`,
        [serverId],
        (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        }
      );
    });
  });

  // 4. Listen for creating a new channel
  ipcMain.handle('create-channel', async (_event, serverId: number, name: string) => {
    return new Promise((resolve, reject) => {
      db.run(
        `INSERT INTO channels (server_id, name) VALUES (?, ?)`,
        [serverId, name],
        function (err) {
          if (err) reject(err);
          else resolve({ id: this.lastID, server_id: serverId, name, type: 'text' });
        }
      );
    });
  });

  // 5. Open native file explorer to select a media file
  ipcMain.handle('select-file', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Attach a file to your note',
      properties: ['openFile'],
      filters: [
        { name: 'Media Files', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'mp4', 'mp3', 'wav'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });

    if (canceled || filePaths.length === 0) {
      return null;
    }
    
    // Convert the Windows/Mac file path into a secure browser URL format
    return `file:///${filePaths[0].replace(/\\/g, '/')}`;
  });

  // 6. Update an existing note
  ipcMain.handle('update-note', async (_event, id: number, content: string) => {
    return new Promise((resolve, reject) => {
      db.run(
        `UPDATE notes SET content = ?, is_edited = 1 WHERE id = ?`,
        [content, id],
        function (err) {
          if (err) reject(err);
          else resolve({ success: true });
        }
      );
    });
  });

  // 7. Delete a note
  ipcMain.handle('delete-note', async (_event, id: number) => {
    return new Promise((resolve, reject) => {
      db.run(
        `DELETE FROM notes WHERE id = ?`,
        [id],
        function (err) {
          if (err) reject(err);
          else resolve({ success: true });
        }
      );
    });
  });

  // 8. Save image from clipboard when pasting
  ipcMain.handle('paste-image', async () => {
    const image = clipboard.readImage();
    
    // Check if there is actually an image copied to the clipboard
    if (image.isEmpty()) {
      return null; 
    }

    // Create a unique filename and save it to your hidden app folder
    const fileName = `pasted_image_${Date.now()}.png`;
    const savePath = path.join(app.getPath('userData'), fileName);
    
    fs.writeFileSync(savePath, image.toPNG());
    
    // In paste-image:
    return `file:///${savePath.replace(/\\/g, '/')}`;
  });

  // 9. Update a channel name
  ipcMain.handle('update-channel', async (_event, id: number, name: string) => {
    return new Promise((resolve, reject) => {
      db.run(
        `UPDATE channels SET name = ? WHERE id = ?`,
        [name, id],
        function (err) {
          if (err) reject(err);
          else resolve({ success: true });
        }
      );
    });
  });

  // 10. Delete a channel (and its notes!)
  ipcMain.handle('delete-channel', async (_event, id: number) => {
    return new Promise((resolve, reject) => {
      // First, delete all notes associated with this channel
      db.run(`DELETE FROM notes WHERE channel_id = ?`, [id], (err) => {
        if (err) reject(err);
        else {
          // Then, delete the channel itself
          db.run(`DELETE FROM channels WHERE id = ?`, [id], function (err) {
            if (err) reject(err);
            else resolve({ success: true });
          });
        }
      });
    });
  });
  
  // 11. Fetch all servers (folders)
  ipcMain.handle('get-servers', async () => {
    return new Promise((resolve, reject) => {
      db.all(`SELECT * FROM servers`, [], (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });
  });

  // 12. Create a new server
ipcMain.handle('create-server', async (_event, name: string) => {
    return new Promise((resolve, reject) => {
      db.run(`INSERT INTO servers (name) VALUES (?)`, [name], function (err) {
        if (err) reject(err);
        else resolve({ id: this.lastID, name: name });
      });
    });
  });

  // 13
ipcMain.handle('update-server', async (_event, id: number, name: string, imageUrl) => {
    return new Promise((resolve, reject) => {
      db.run(`UPDATE servers SET name = ? WHERE id = ? imageUrl = ?`, [name, id, imageUrl], (err) => err ? reject(err) : resolve({ success: true }));
    });
  });

  // 14
  ipcMain.handle('delete-server', async (_event, id: number) => {
    return new Promise((resolve, reject) => {
      // Nuclear delete: Notes -> Channels -> Server
      db.run(`DELETE FROM notes WHERE channel_id IN (SELECT id FROM channels WHERE server_id = ?)`, [id], (err) => {
        if (err) return reject(err);
        db.run(`DELETE FROM channels WHERE server_id = ?`, [id], (err) => {
          if (err) return reject(err);
          db.run(`DELETE FROM servers WHERE id = ?`, [id], (err) => err ? reject(err) : resolve({ success: true }));
        });
      });
    });
  });

  // 15. Open native file explorer to select an image for server
  ipcMain.handle('select-image', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'Select Server Image',
    properties: ['openFile'],
    filters: [
      { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp'] }
    ]
  });

  if (!canceled && filePaths.length > 0) {
    return filePaths[0]; // Returns the absolute file path
  }
  return null;
});

  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
