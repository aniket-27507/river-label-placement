# How to Push to GitHub - Authentication Fix

## The Problem
GitHub no longer accepts passwords for Git operations. You need to use a **Personal Access Token (PAT)** or **SSH keys**.

## Solution 1: Personal Access Token (Easiest)

### Step 1: Create a Personal Access Token

1. Go to: https://github.com/settings/tokens
2. Click **"Generate new token"** → **"Generate new token (classic)"**
3. Fill in:
   - **Note**: `River Label Placement Project`
   - **Expiration**: Choose 90 days or No expiration
   - **Scopes**: Check ✅ **`repo`** (Full control of private repositories)
4. Click **"Generate token"** at the bottom
5. **COPY THE TOKEN IMMEDIATELY** (you won't see it again!)
   - It looks like: `ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`

### Step 2: Push Using the Token

When you run `git push`, use the token as your password:

```bash
git push -u origin main
```

When prompted:
- **Username**: `aniket-27507`
- **Password**: Paste your Personal Access Token (not your GitHub password!)

### Alternative: Store Credentials (Windows)

To avoid entering the token every time:

```bash
# Configure Git Credential Manager
git config --global credential.helper manager-core

# Then push (will prompt once, then remember)
git push -u origin main
```

---

## Solution 2: Use SSH (More Secure, One-Time Setup)

### Step 1: Check for Existing SSH Key

```bash
ls -al ~/.ssh
```

Look for files named `id_rsa` or `id_ed25519`. If you see them, skip to Step 3.

### Step 2: Generate SSH Key

```bash
ssh-keygen -t ed25519 -C "your_email@example.com"
```

- Press Enter to accept default file location
- Enter a passphrase (optional but recommended)
- This creates: `~/.ssh/id_ed25519` (private) and `~/.ssh/id_ed25519.pub` (public)

### Step 3: Add SSH Key to GitHub

1. Copy your public key:
   ```bash
   cat ~/.ssh/id_ed25519.pub
   ```
   Copy the entire output (starts with `ssh-ed25519`)

2. Go to: https://github.com/settings/keys
3. Click **"New SSH key"**
4. Fill in:
   - **Title**: `My Computer` (or any name)
   - **Key**: Paste the copied public key
5. Click **"Add SSH key"**

### Step 4: Change Remote to SSH

```bash
git remote set-url origin git@github.com:aniket-27507/river-label-placement.git
```

### Step 5: Test and Push

```bash
# Test SSH connection
ssh -T git@github.com
# Should say: "Hi aniket-27507! You've successfully authenticated..."

# Push
git push -u origin main
```

---

## Solution 3: GitHub CLI (Alternative)

If you have GitHub CLI installed:

```bash
gh auth login
gh repo create river-label-placement --public --source=. --remote=origin --push
```

---

## Quick Fix (If You Already Have a Token)

If you already created a token, just use it when prompted:

```bash
git push -u origin main
```

When asked for password, paste your token (starts with `ghp_`).

---

## Troubleshooting

### "Permission denied" error
- Make sure your token has `repo` scope checked
- Token might have expired - create a new one

### "Repository not found" error
- Make sure the repository exists on GitHub: https://github.com/aniket-27507/river-label-placement
- Check you have write access

### Still having issues?
Try clearing cached credentials:
```bash
git credential-manager-core erase
# Then try pushing again
```

---

## Recommended: Use SSH for Long-Term

SSH keys are more secure and don't expire. Once set up, you never need to enter credentials again.
