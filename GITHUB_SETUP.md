# GitHub Setup Guide

## Steps to Push to GitHub

### 1. Create a New Repository on GitHub

1. Go to [GitHub](https://github.com) and sign in
2. Click the **"+"** icon in the top right → **"New repository"**
3. Fill in the repository details:
   - **Repository name**: `river-label-placement` (or your preferred name)
   - **Description**: `Advanced cartographic label placement algorithm for river polygons using Voronoi medial axis extraction`
   - **Visibility**: Choose Public or Private
   - **DO NOT** initialize with README, .gitignore, or license (we already have these)
4. Click **"Create repository"**

### 2. Add Remote and Push

After creating the repository, GitHub will show you commands. Use these:

```bash
# Add the remote repository (replace YOUR_USERNAME with your GitHub username)
git remote add origin https://github.com/YOUR_USERNAME/river-label-placement.git

# Rename branch to main (if needed)
git branch -M main

# Push to GitHub
git push -u origin main
```

### 3. Alternative: Using SSH

If you have SSH keys set up with GitHub:

```bash
git remote add origin git@github.com:YOUR_USERNAME/river-label-placement.git
git branch -M main
git push -u origin main
```

### 4. Verify

After pushing, refresh your GitHub repository page. You should see:
- ✅ All files uploaded
- ✅ README.md displayed on the repository homepage
- ✅ Proper project structure

## Repository Structure on GitHub

Your repository will have:

```
river-label-placement/
├── README.md                 # Main project documentation
├── ALGORITHM.md             # Detailed algorithm documentation
├── GITHUB_SETUP.md          # This file
├── .gitignore               # Git ignore rules
├── frontend/                # React application
│   ├── src/
│   │   ├── algorithm/      # Core algorithms
│   │   ├── components/     # React components
│   │   └── ...
│   └── README.md           # Frontend-specific docs
├── Problem 1 - river.wkt   # Example data
├── improvement.md           # Development notes
└── plan.md                  # Project plan
```

## Adding a License (Optional)

If you want to add a license:

1. Create a file named `LICENSE` (or `LICENSE.md`)
2. Choose an appropriate license (MIT, Apache 2.0, etc.)
3. Commit and push:

```bash
git add LICENSE
git commit -m "Add LICENSE file"
git push
```

## Setting Up GitHub Pages (Optional)

To host a live demo:

1. Go to repository **Settings** → **Pages**
2. Under **Source**, select **"Deploy from a branch"**
3. Choose branch: `main` and folder: `/frontend/dist`
4. Click **Save**
5. Build the frontend first:

```bash
cd frontend
npm run build
cd ..
git add frontend/dist
git commit -m "Add build output for GitHub Pages"
git push
```

Your site will be available at: `https://YOUR_USERNAME.github.io/river-label-placement/`

## Adding Topics/Tags

On your GitHub repository page:
1. Click the gear icon ⚙️ next to "About"
2. Add topics like:
   - `cartography`
   - `voronoi-diagram`
   - `label-placement`
   - `computational-geometry`
   - `react`
   - `svg`
   - `algorithm`

## Troubleshooting

### Authentication Issues

If you get authentication errors:
- Use a Personal Access Token instead of password
- Or set up SSH keys: https://docs.github.com/en/authentication/connecting-to-github-with-ssh

### Large Files

If you have large files (>100MB):
- Consider using Git LFS: `git lfs install`
- Or exclude them in `.gitignore`

### Branch Name

If your default branch is `master` instead of `main`:
```bash
git branch -M main
git push -u origin main
```

## Next Steps

After pushing to GitHub:

1. ✅ Share the repository link
2. ✅ Add collaborators (if needed)
3. ✅ Set up CI/CD (optional)
4. ✅ Create issues for future improvements
5. ✅ Add a demo GIF/screenshot to README

---

**Need help?** Check GitHub's documentation: https://docs.github.com/en/get-started
