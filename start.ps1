# ResearchPilot AI — Local Development Launcher
Write-Host "Starting ResearchPilot AI Backend (port 8000) & Frontend (port 3000)..." -ForegroundColor Cyan

$BackendJob = Start-Process -FilePath "e:\My_Projects\ai_research_pilot\backend\.venv\Scripts\python.exe" `
  -ArgumentList "-m", "uvicorn", "app.main:app", "--reload", "--reload-exclude", "uploads/*", "--reload-exclude", "qdrant_storage/*", "--reload-exclude", "*.db*", "--port", "8000" `
  -WorkingDirectory "e:\My_Projects\ai_research_pilot\backend" `
  -PassThru

$FrontendJob = Start-Process -FilePath "npm.cmd" `
  -ArgumentList "run", "dev" `
  -WorkingDirectory "e:\My_Projects\ai_research_pilot\frontend" `
  -PassThru

Write-Host "Backend PID: $($BackendJob.Id) | Frontend PID: $($FrontendJob.Id)" -ForegroundColor Green
Write-Host "Open http://localhost:3000 in your browser. Press Ctrl+C or close windows to stop." -ForegroundColor Yellow
