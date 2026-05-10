import { useState, useEffect } from 'react'
import AIBuildCoach from './AIBuildCoach.jsx'

export default function App() {
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [updateDownloaded, setUpdateDownloaded] = useState(false)
  const [updateInfo, setUpdateInfo] = useState(null)

  useEffect(() => {
    // Only runs in Electron (window.electronAPI won't exist in browser)
    if (!window.electronAPI) return

    window.electronAPI.onUpdateAvailable((info) => {
      setUpdateAvailable(true)
      setUpdateInfo(info)
    })

    window.electronAPI.onUpdateDownloaded((info) => {
      setUpdateDownloaded(true)
      setUpdateInfo(info)
    })

    return () => {
      window.electronAPI.removeAllListeners('update-available')
      window.electronAPI.removeAllListeners('update-downloaded')
    }
  }, [])

  function handleRestart() {
    window.electronAPI?.restartAndInstall()
  }

  return (
    <>
      {/* Update banner - sits at very top */}
      {updateAvailable && !updateDownloaded && (
        <div style={{
          background: '#1a1a2e', borderBottom: '1px solid #5a5aff',
          padding: '10px 20px', textAlign: 'center',
          fontSize: 12, color: '#aaa', fontFamily: 'monospace',
          letterSpacing: 1,
        }}>
          ⬇ Downloading update {updateInfo?.version}...
        </div>
      )}

      {updateDownloaded && (
        <div style={{
          background: '#0a1f14', borderBottom: '1px solid #2aff8f',
          padding: '10px 20px', display: 'flex', alignItems: 'center',
          justifyContent: 'center', gap: 16,
          fontSize: 12, color: '#2aff8f', fontFamily: 'monospace',
        }}>
          <span>✅ Update {updateInfo?.version} ready to install!</span>
          <button
            onClick={handleRestart}
            style={{
              background: '#2aff8f', color: '#000', border: 'none',
              padding: '5px 14px', borderRadius: 3, cursor: 'pointer',
              fontFamily: 'monospace', fontWeight: 'bold', fontSize: 11,
              letterSpacing: 1,
            }}
          >
            RESTART & UPDATE
          </button>
          <button
            onClick={() => setUpdateDownloaded(false)}
            style={{
              background: 'transparent', color: '#555', border: 'none',
              cursor: 'pointer', fontSize: 11, fontFamily: 'monospace',
            }}
          >
            later
          </button>
        </div>
      )}

      <AIBuildCoach />
    </>
  )
}
