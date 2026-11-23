# Ouvrir l'accès au deuxième PC (DESKTOP-MDMI3PT)

À coller **une seule fois** sur le deuxième PC, dans **PowerShell en administrateur**
(clic droit sur Démarrer → « Terminal (administrateur) »).

Ce bloc installe le serveur SSH de Windows et autorise **seulement** la clé de ce PC-ci
(192.168.1.188). Aucun mot de passe n'est partagé. L'accès se retire en supprimant
la ligne de la clé dans `C:\ProgramData\ssh\administrators_authorized_keys`.

```powershell
Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0
Start-Service sshd; Set-Service sshd -StartupType Automatic
$k = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAINZIkHovPQq9GXXWEA/s6s2wlWQNEBnHA5H2IW4trYdq halaqa-installation'
$f = 'C:\ProgramData\ssh\administrators_authorized_keys'
Add-Content -Path $f -Value $k; icacls $f /inheritance:r /grant '*S-1-5-32-544:F' /grant '*S-1-5-18:F' | Out-Null
New-Item -ItemType Directory -Force "$env:USERPROFILE\.ssh" | Out-Null; Add-Content "$env:USERPROFILE\.ssh\authorized_keys" $k
Get-NetFirewallRule -Name OpenSSH-Server-In-TCP -ErrorAction SilentlyContinue | Set-NetFirewallRule -RemoteAddress 192.168.1.188
"OK - utilisateur : $env:USERNAME"
```

À la fin, il affiche `OK - utilisateur : …` : donne-moi ce nom d'utilisateur.
