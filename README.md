# Interactive Diagramming Platform 🎨🖌️

A real-time collaborative diagramming platform built with HTML5 Canvas, Node.js, Express, and Socket.IO. Multiple users can draw together on the same canvas with real-time synchronization.

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![Node](https://img.shields.io/badge/node-%3E%3D18.x-green)
![License](https://img.shields.io/badge/license-MIT-yellow)

## ✨ Features

- 🎨🖌️ **Real-time Collaboration** - Multiple users can draw simultaneously
- 🌈 **Color-coded Users** - Each user gets a unique color
- 👥 **User Presence** - See who's online with live cursor tracking
- ↩️ **Global Undo/Redo** - Undo and redo operations across all users
- 🗑️ **Clear Canvas** - Clear the entire canvas for everyone
- 🏠 **Room System** - Create separate drawing rooms via URL parameters
- 🔄 **Auto Sync** - New users automatically see existing drawings
- 👤 **Username System** - Personalized user names with welcome banner
- 📊 **Real-time Updates** - Instant synchronization via WebSocket

## 🚀 Quick Start

### Local Development

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Start the Server**
   ```bash
   npm start
   ```

3. **Open in Browser**
   ```
   http://localhost:3000
   ```

### Deploy to Vercel

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed deployment instructions.

**Quick Deploy:**
```bash
# 1. Push to GitHub
git init
git add .
git commit -m "Initial commit"
git push origin main

# 2. Deploy to Vercel
# - Go to vercel.com
# - Import your repository
# - Click Deploy
```

## 📁 Project Structure

```
interactive-diagramming-platform/
├── client/                 # Frontend files
│   ├── index.html         # Main HTML page
│   ├── style.css          # Styles
│   ├── main.js            # Application logic
│   ├── canvas.js          # Canvas drawing manager
│   └── websocket.js       # WebSocket communication
├── server/                # Backend files
│   ├── server.js          # Main server
│   ├── rooms.js           # Room management
│   └── drawing-state.js   # Drawing state manager
├── package.json           # Dependencies
├── vercel.json            # Vercel configuration
└── README.md              # This file
```

## 🎮 How to Use

1. **Enter Your Name** - Enter your name in the welcome banner
2. **Start Drawing** - Use the brush tool to draw
3. **Invite Others** - Share the URL with others to collaborate
4. **Use Rooms** - Add `?room=yourroom` to URL for private rooms
5. **Change Tools** - Switch between brush and eraser
6. **Adjust Size** - Use the slider to change brush size
7. **Pick Colors** - Choose your drawing color

## 🛠️ Technologies

- **Frontend**: HTML5 Canvas, Vanilla JavaScript
- **Backend**: Node.js, Express
- **Real-time**: Socket.IO
- **Deployment**: Vercel-ready

## 📝 Environment Variables

Optional environment variables (create `.env` file):

```env
PORT=3000
NODE_ENV=development
CORS_ORIGIN=*  # Set to your domain in production
```

## 🌐 Room System

Create separate drawing rooms by adding `?room=roomname` to the URL:

- `http://localhost:3000?room=team1` - Team 1's room
- `http://localhost:3000?room=team2` - Team 2's room
- `http://localhost:3000` - Default room

Each room has its own isolated canvas and users.

## 🤝 Contributing

Contributions welcome! Feel free to submit issues and pull requests.

## 📄 License

MIT License - feel free to use this project for learning or production!



---

**Made for Vercel** ▲
