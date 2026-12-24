import { useEffect, useRef, useState } from 'react'
import { PetPortrait } from './PetViewer2D'
import { SPECIES, analyzePhoto } from '../lib/petModels'

const MAX_SIZE = 12 * 1024 * 1024

export default function CreatePetModal({ onClose, onCreate }) {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [analysis, setAnalysis] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [species, setSpecies] = useState('cat')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const inputRef = useRef(null)
  const analysisSeq = useRef(0)

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy])

  const handleFile = async (picked) => {
    if (!picked) return
    setError('')
    if (!picked.type.startsWith('image/')) {
      setError('请选择图片文件（JPG / PNG / WebP）')
      return
    }
    if (picked.size > MAX_SIZE) {
      setError('图片请小于 12MB')
      return
    }
    if (preview) URL.revokeObjectURL(preview)
    setFile(picked)
    setPreview(URL.createObjectURL(picked))
    setAnalysis(null)
    setAnalyzing(true)
    const seq = ++analysisSeq.current
    try {
      const result = await analyzePhoto(picked)
      if (seq !== analysisSeq.current) return
      setAnalysis(result)
      if (!name.trim()) setName('我的小可爱')
    } catch (err) {
      if (seq !== analysisSeq.current) return
      setError(err?.message || '照片分析失败，请换一张试试')
    } finally {
      if (seq === analysisSeq.current) setAnalyzing(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    if (busy || !file || !analysis) return
    if (!name.trim()) {
      setError('给宠物取个名字吧')
      return
    }
    setError('')
    setBusy(true)
    try {
      await onCreate({
        name: name.trim(),
        species,
        palette: analysis.palette,
        pattern: analysis.pattern,
        file,
      })
    } catch (err) {
      setError(err?.message || '创建失败，请稍后重试')
      setBusy(false)
    }
  }

  const changeFile = () => {
    inputRef.current?.click()
  }

  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form className="modal-card create-modal" onSubmit={submit}>
        <header className="modal-head">
          <div>
            <h2>用照片生成宠物</h2>
            <p>系统会提取照片的主色与明暗斑纹，生成专属配色。</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} disabled={busy} aria-label="关闭">
            ×
          </button>
        </header>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => handleFile(e.target.files?.[0])}
        />

        {!preview ? (
          <div
            className="dropzone"
            onClick={changeFile}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              handleFile(e.dataTransfer.files?.[0])
            }}
          >
            <span className="drop-icon" aria-hidden="true">
              +
            </span>
            <strong>点击或拖拽上传宠物照片</strong>
            <small>支持 JPG / PNG / WebP，建议主体清晰、背景干净</small>
          </div>
        ) : (
          <div className="create-body">
            <div className="photo-pane">
              <img src={preview} alt="宠物照片预览" />
              <button type="button" className="btn btn-ghost btn-sm" onClick={changeFile}>
                重选照片
              </button>
              {analyzing && <div className="analyzing">正在分析配色与斑纹…</div>}
            </div>

            <div className="analysis-pane">
              {analysis ? (
                <>
                  <div className="field">
                    <span className="field-label">提取到的配色</span>
                    <div className="swatches">
                      {analysis.palette.map((color) => (
                        <span key={color} style={{ background: color }} title={color} />
                      ))}
                    </div>
                  </div>
                  <div className="field">
                    <span className="field-label">斑纹采样</span>
                    <div className="pattern-preview">
                      {analysis.pattern.map((v, i) => (
                        <i
                          key={i}
                          style={{
                            background: analysis.palette[1] || analysis.palette[0],
                            opacity: 0.12 + v * 0.88,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="analysis-placeholder">等待照片分析…</div>
              )}

              <div className="field">
                <span className="field-label">选择宠物形态</span>
                <div className="species-options">
                  {SPECIES.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      className={`species-option ${species === item.key ? 'active' : ''}`}
                      onClick={() => setSpecies(item.key)}
                    >
                      {analysis && (
                        <PetPortrait
                          pet={{
                            id: `preview-${item.key}`,
                            name,
                            species: item.key,
                            palette: analysis.palette,
                            pattern: analysis.pattern,
                          }}
                          size={72}
                        />
                      )}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="field">
                <span className="field-label">名字</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={12}
                  placeholder="给它取个名字"
                />
              </label>
            </div>
          </div>
        )}

        {error && <p className="form-error">{error}</p>}

        <footer className="modal-foot">
          <span className="modal-tip">生成后可随时切换 3D / 2D 视角</span>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              取消
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!analysis || analyzing || busy}
            >
              {busy ? '生成中…' : '生成宠物'}
            </button>
          </div>
        </footer>
      </form>
    </div>
  )
}
