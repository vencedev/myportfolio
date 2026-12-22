'use strict';

const editorHost = document.querySelector("[data-project-editor]");
const statusMessage = document.querySelector("[data-admin-status]");
let portfolioData;
const stagedImages = new Map();
const previewUrls = new Map();
const newProjectIds = new Set();
const projectCategories = ["Web design", "Applications", "Web development"];
const projectWizard = document.querySelector("[data-project-wizard]");
const wizardForm = document.querySelector("[data-project-wizard-form]");
const wizardDetailsStep = document.querySelector("[data-project-wizard-details]");
const wizardImagesStep = document.querySelector("[data-project-wizard-images]");
const wizardProgress = document.querySelector("[data-project-wizard-progress]");
const wizardHeading = document.querySelector("[data-project-wizard-heading]");
const wizardHelp = document.querySelector("[data-project-wizard-help]");
const wizardStatus = document.querySelector("[data-project-wizard-status]");
const wizardTitleInput = document.querySelector("[data-wizard-title]");
const wizardDescriptionInput = document.querySelector("[data-wizard-description]");
const wizardWebsiteInput = document.querySelector("[data-wizard-website]");
const wizardCategoryInput = document.querySelector("[data-wizard-category]");
const wizardImageInput = document.querySelector("[data-wizard-images-input]");
const wizardImageNote = document.querySelector("[data-wizard-images-note]");
const wizardImageGallery = document.querySelector("[data-wizard-images-gallery]");
const wizardBackButton = document.querySelector("[data-wizard-back]");
const wizardNextButton = document.querySelector("[data-wizard-next]");
const wizardCreateButton = document.querySelector("[data-wizard-create]");
const wizardCancelButton = document.querySelector("[data-wizard-cancel]");
let wizardImageFiles = [];
let wizardPreviewUrls = [];
let wizardStep = 1;

const imageExtensions = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"]
]);
const maxImageSize = 15 * 1024 * 1024;
const maxTotalImageSize = 90 * 1024 * 1024;

const setStatus = (message) => {
  statusMessage.textContent = message;
};

const isHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const encodeImage = async (file) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
};

const readPortfolioData = (data) => {
  if (!data || !Array.isArray(data.projects)) {
    throw new Error("portfolio-data.json must contain a projects array.");
  }

  const projectIds = new Set();
  data.projects = data.projects.map((project) => {
    if (!project || ["id", "title", "category", "description"].some(
      (key) => typeof project[key] !== "string"
    ) || !/^[a-z0-9][a-z0-9-]*$/.test(project.id) || !projectCategories.includes(project.category)) {
      throw new Error("Every project must have text values for id, title, category, and description.");
    }
    const websiteUrl = project.websiteUrl === undefined ? "" : project.websiteUrl;
    if (typeof websiteUrl !== "string" || websiteUrl.length > 2048 ||
        (websiteUrl && !isHttpUrl(websiteUrl))) {
      throw new Error(`Project "${project.title}" has an invalid website URL.`);
    }
    if (projectIds.has(project.id)) {
      throw new Error(`Duplicate project id: ${project.id}`);
    }
    projectIds.add(project.id);
    const images = Array.isArray(project.images)
      ? project.images
      : typeof project.image === "string" && project.image ? [project.image] : [];
    if (!images.length || images.length > 30 || images.some((image) => typeof image !== "string")) {
      throw new Error(`Project "${project.title}" must have between 1 and 30 images.`);
    }
    return {
      id: project.id,
      title: project.title,
      category: project.category,
      images,
      description: project.description,
      websiteUrl
    };
  });

  return data;
};

const validateImageFiles = (files, currentCount, pendingFiles = []) => {
  if (files.some((file) => !imageExtensions.has(file.type))) {
    return "Unsupported image type. Choose JPG, PNG, WebP, or GIF images.";
  }
  if (files.some((file) => file.size > maxImageSize)) {
    return "Image is too large. Maximum image size is 15 MB.";
  }

  const stagedSize = Array.from(stagedImages.values())
    .reduce((total, stagedFiles) => total + stagedFiles.reduce((sum, file) => sum + file.size, 0), 0);
  const totalSize = stagedSize +
    pendingFiles.reduce((total, file) => total + file.size, 0) +
    files.reduce((total, file) => total + file.size, 0);
  if (totalSize > maxTotalImageSize) {
    return "Uploads exceed the 90 MB total limit.";
  }
  if (currentCount + files.length > 30) {
    return "A project can have up to 30 images.";
  }
  return "";
};

const setWizardStep = (step) => {
  wizardStep = step;
  wizardDetailsStep.hidden = step !== 1;
  wizardImagesStep.hidden = step !== 2;
  wizardProgress.textContent = `Step ${step} of 2`;
  wizardHeading.textContent = step === 1 ? "Project details" : "Add project images";
  wizardHelp.textContent = step === 1
    ? "Enter the project information, then continue to add its images."
    : "Choose at least one image. You can select multiple images.";
  wizardBackButton.hidden = step === 1;
  wizardNextButton.hidden = step === 2;
  wizardCreateButton.hidden = step === 1;
  wizardImageInput.required = wizardImageFiles.length === 0;
  wizardStatus.textContent = "";
};

const renderWizardImages = () => {
  wizardImageGallery.replaceChildren();
  wizardImageFiles.forEach((file, index) => {
    const tile = document.createElement("div");
    tile.className = "admin-image-tile";
    const image = document.createElement("img");
    image.className = "admin-image-preview";
    image.src = wizardPreviewUrls[index];
    image.alt = `${file.name} (not saved yet)`;
    const removeButton = document.createElement("button");
    removeButton.className = "admin-image-remove-btn";
    removeButton.type = "button";
    removeButton.textContent = "Remove";
    removeButton.setAttribute("aria-label", `Remove ${file.name}`);
    removeButton.addEventListener("click", () => {
      wizardImageFiles.splice(index, 1);
      URL.revokeObjectURL(wizardPreviewUrls.splice(index, 1)[0]);
      renderWizardImages();
    });
    tile.append(image, removeButton);
    wizardImageGallery.append(tile);
  });
  wizardImageInput.required = wizardImageFiles.length === 0;
  wizardImageNote.textContent = `${wizardImageFiles.length} image(s) selected. Each project can have up to 30 images.`;
};

const resetProjectWizard = () => {
  wizardPreviewUrls.forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
  wizardImageFiles = [];
  wizardPreviewUrls = [];
  wizardForm.reset();
  wizardWebsiteInput.setCustomValidity("");
  renderWizardImages();
  setWizardStep(1);
};

const nextProjectId = () => {
  let number = 1;
  while (portfolioData.projects.some((project) => project.id === `new-project-${number}`)) number++;
  return `new-project-${number}`;
};

const syncFormToData = (form) => {
  portfolioData.projects = portfolioData.projects.map((project) => ({
    ...project,
    title: form.querySelector(`[data-project-title="${project.id}"]`).value,
    description: form.querySelector(`[data-project-description="${project.id}"]`).value,
    category: form.querySelector(`[data-project-category="${project.id}"]`).value,
    websiteUrl: form.querySelector(`[data-project-website-url="${project.id}"]`).value
  }));
};

const renderEditor = () => {
  const form = document.createElement("form");
  form.className = "admin-project-list";
  form.dataset.adminForm = "";

  const addButton = document.createElement("button");
  addButton.className = "form-btn admin-add-btn";
  addButton.type = "button";
  addButton.textContent = "Add project";
  form.append(addButton);

  portfolioData.projects.forEach((project, index) => {
    const card = document.createElement("section");
    card.className = "content-card admin-project-card";

    const heading = document.createElement("h2");
    heading.className = "h3";
    heading.textContent = `${index + 1}. ${project.title}`;
    card.append(heading);

    const titleLabel = document.createElement("label");
    titleLabel.className = "admin-field";
    titleLabel.textContent = "Project title";
    const titleInput = document.createElement("input");
    titleInput.className = "form-input";
    titleInput.name = `title-${project.id}`;
    titleInput.value = project.title;
    titleInput.maxLength = 100;
    titleInput.required = true;
    titleInput.dataset.projectTitle = project.id;
    titleLabel.append(titleInput);

    const descriptionLabel = document.createElement("label");
    descriptionLabel.className = "admin-field";
    descriptionLabel.textContent = "Description";
    const descriptionInput = document.createElement("textarea");
    descriptionInput.className = "form-input admin-description-input";
    descriptionInput.name = `description-${project.id}`;
    descriptionInput.value = project.description;
    descriptionInput.maxLength = 2000;
    descriptionInput.placeholder = "Add a short description for this project.";
    descriptionInput.dataset.projectDescription = project.id;
    descriptionLabel.append(descriptionInput);

    const websiteLabel = document.createElement("label");
    websiteLabel.className = "admin-field";
    websiteLabel.textContent = "Website URL (optional)";
    const websiteInput = document.createElement("input");
    websiteInput.className = "form-input";
    websiteInput.type = "url";
    websiteInput.name = `website-${project.id}`;
    websiteInput.value = project.websiteUrl;
    websiteInput.maxLength = 2048;
    websiteInput.placeholder = "https://example.com";
    websiteInput.dataset.projectWebsiteUrl = project.id;
    websiteLabel.append(websiteInput);

    const categoryLabel = document.createElement("label");
    categoryLabel.className = "admin-field";
    categoryLabel.textContent = "Category";
    const categorySelect = document.createElement("select");
    categorySelect.className = "form-input";
    categorySelect.dataset.projectCategory = project.id;
    projectCategories.forEach((categoryName) => {
      const option = document.createElement("option");
      option.value = categoryName;
      option.textContent = categoryName;
      categorySelect.append(option);
    });
    categorySelect.value = project.category;
    categoryLabel.append(categorySelect);

    const imageLabel = document.createElement("label");
    imageLabel.className = "admin-field";
    imageLabel.textContent = "Project images (select multiple)";
    const imageInput = document.createElement("input");
    imageInput.className = "form-input admin-image-input";
    imageInput.type = "file";
    imageInput.multiple = true;
    imageInput.accept = Array.from(imageExtensions.keys()).join(",");
    imageInput.dataset.projectImage = project.id;
    imageLabel.append(imageInput);

    const imageGallery = document.createElement("div");
    imageGallery.className = "admin-image-gallery";
    const imageNote = document.createElement("p");
    imageNote.className = "admin-image-note";
    const renderImageGallery = () => {
      imageGallery.replaceChildren();
      const stagedFiles = stagedImages.get(project.id) || [];
      const stagedPreviews = previewUrls.get(project.id) || [];

      const addImageTile = (src, label, onRemove) => {
        const tile = document.createElement("div");
        tile.className = "admin-image-tile";
        const image = document.createElement("img");
        image.className = "admin-image-preview";
        image.src = src;
        image.alt = label;
        const removeButton = document.createElement("button");
        removeButton.className = "admin-image-remove-btn";
        removeButton.type = "button";
        removeButton.textContent = "Remove";
        removeButton.setAttribute("aria-label", `Remove ${label}`);
        removeButton.addEventListener("click", onRemove);
        tile.append(image, removeButton);
        imageGallery.append(tile);
      };

      project.images.forEach((imagePath, imageIndex) => {
        addImageTile(imagePath, `${project.title} image ${imageIndex + 1}`, () => {
          project.images.splice(imageIndex, 1);
          renderImageGallery();
          setStatus("Image removed from the draft. Save changes to delete it from assets/images.");
        });
      });

      stagedFiles.forEach((file, imageIndex) => {
        addImageTile(stagedPreviews[imageIndex], `${file.name} (not saved yet)`, () => {
          stagedFiles.splice(imageIndex, 1);
          const [previewUrl] = stagedPreviews.splice(imageIndex, 1);
          URL.revokeObjectURL(previewUrl);
          if (!stagedFiles.length) {
            stagedImages.delete(project.id);
            previewUrls.delete(project.id);
          }
          renderImageGallery();
          setStatus("New image removed from the draft.");
        });
      });

      const imageCount = project.images.length + stagedFiles.length;
      imageInput.required = imageCount === 0;
      imageInput.disabled = imageCount >= 30;
      imageNote.textContent = `${project.images.length} saved image(s), ${stagedFiles.length} waiting to upload. Each project can have up to 30 images.`;
    };

    imageInput.addEventListener("change", () => {
      const files = Array.from(imageInput.files);
      const currentFiles = stagedImages.get(project.id) || [];
      imageInput.value = "";
      if (!files.length) {
        return;
      }

      const error = validateImageFiles(files, project.images.length + currentFiles.length);
      if (error) {
        setStatus(error);
        return;
      }

      const currentPreviews = previewUrls.get(project.id) || [];
      files.forEach((file) => {
        currentFiles.push(file);
        currentPreviews.push(URL.createObjectURL(file));
      });
      stagedImages.set(project.id, currentFiles);
      previewUrls.set(project.id, currentPreviews);
      renderImageGallery();
      setStatus(`${files.length} image(s) added. Save changes to upload them.`);
    });
    renderImageGallery();

    const deleteButton = document.createElement("button");
    deleteButton.className = "admin-delete-btn";
    deleteButton.type = "button";
    deleteButton.textContent = "Delete project";
    deleteButton.addEventListener("click", () => {
      if (!window.confirm(`Remove "${project.title || "this project"}" from the portfolio? Save to apply the change.`)) return;
      syncFormToData(form);
      portfolioData.projects = portfolioData.projects.filter((item) => item.id !== project.id);
      newProjectIds.delete(project.id);
      stagedImages.delete(project.id);
      (previewUrls.get(project.id) || []).forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
      previewUrls.delete(project.id);
      renderEditor();
      setStatus("Project removed from this draft. Save changes to delete its unused images from assets/images.");
    });

    card.append(titleLabel, descriptionLabel, websiteLabel, categoryLabel, imageLabel, imageGallery, imageNote, deleteButton);
    form.append(card);
  });

  const saveButton = document.createElement("button");
  saveButton.className = "form-btn admin-save-btn";
  saveButton.type = "submit";
  saveButton.textContent = "Save changes";
  form.append(saveButton);
  editorHost.replaceChildren(form);

  addButton.addEventListener("click", () => {
    syncFormToData(form);
    resetProjectWizard();
    projectWizard.showModal();
    projectWizard.scrollTop = 0;
    wizardHeading.focus({ preventScroll: true });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    syncFormToData(form);
    const updatedProjects = portfolioData.projects.map((project) => ({
      ...project,
      title: project.title.trim(),
      description: project.description.trim(),
      websiteUrl: project.websiteUrl.trim()
    }));

    if (updatedProjects.some((project) => !project.title)) {
      setStatus("Every project needs a title.");
      return;
    }
    if (updatedProjects.some((project) => project.websiteUrl && !isHttpUrl(project.websiteUrl))) {
      setStatus("Website URLs must use http:// or https://.");
      return;
    }

    try {
      const images = [];
      for (const project of updatedProjects) {
        for (const file of stagedImages.get(project.id) || []) {
          images.push({
            projectId: project.id,
            type: file.type,
            data: await encodeImage(file)
          });
        }
      }

      const response = await fetch("/api/portfolio", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projects: updatedProjects, images })
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || `Save failed (${response.status}).`);
      }

      portfolioData = readPortfolioData(result);
      previewUrls.forEach((urls) => urls.forEach((url) => URL.revokeObjectURL(url)));
      previewUrls.clear();
      stagedImages.clear();
      newProjectIds.clear();
      renderEditor();
      setStatus(result.cleanupWarnings && result.cleanupWarnings.length
        ? `Saved, but could not delete these image files: ${result.cleanupWarnings.join(", ")}`
        : "Saved directly to the project folder.");
    } catch (error) {
      setStatus(`Could not save changes: ${error.message}`);
    }
  });
};

wizardNextButton.addEventListener("click", () => {
  wizardWebsiteInput.setCustomValidity(
    wizardWebsiteInput.value && !isHttpUrl(wizardWebsiteInput.value.trim())
      ? "Website URLs must use http:// or https://."
      : ""
  );
  if (!wizardTitleInput.reportValidity() || !wizardWebsiteInput.reportValidity()) return;
  setWizardStep(2);
  wizardImageInput.focus();
});

wizardBackButton.addEventListener("click", () => {
  setWizardStep(1);
  wizardTitleInput.focus();
});

wizardWebsiteInput.addEventListener("input", () => wizardWebsiteInput.setCustomValidity(""));

wizardImageInput.addEventListener("change", () => {
  const files = Array.from(wizardImageInput.files);
  wizardImageInput.value = "";
  if (!files.length) return;

  const error = validateImageFiles(files, wizardImageFiles.length, wizardImageFiles);
  if (error) {
    wizardStatus.textContent = error;
    return;
  }

  files.forEach((file) => {
    wizardImageFiles.push(file);
    wizardPreviewUrls.push(URL.createObjectURL(file));
  });
  wizardStatus.textContent = "";
  renderWizardImages();
});

wizardCancelButton.addEventListener("click", () => {
  resetProjectWizard();
  projectWizard.close();
});

projectWizard.addEventListener("cancel", resetProjectWizard);

wizardForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (wizardStep === 1) {
    wizardNextButton.click();
    return;
  }
  if (!wizardForm.reportValidity()) return;

  const id = nextProjectId();
  portfolioData.projects.push({
    id,
    title: wizardTitleInput.value.trim(),
    category: wizardCategoryInput.value,
    images: [],
    description: wizardDescriptionInput.value.trim(),
    websiteUrl: wizardWebsiteInput.value.trim()
  });
  stagedImages.set(id, wizardImageFiles);
  previewUrls.set(id, wizardPreviewUrls);
  newProjectIds.add(id);
  wizardImageFiles = [];
  wizardPreviewUrls = [];
  wizardForm.reset();
  wizardWebsiteInput.setCustomValidity("");
  renderWizardImages();
  setWizardStep(1);
  projectWizard.close();
  renderEditor();
  setStatus("Project added to draft. Click Save changes to write it to the project folder.");
});

const loadProjects = async () => {
  try {
    const response = await fetch("/api/portfolio", { cache: "no-store" });
    if (!response.ok) throw new Error(`Request failed (${response.status}).`);
    portfolioData = readPortfolioData(await response.json());
    renderEditor();
    setStatus(`${portfolioData.projects.length} projects loaded. Changes save directly to the project folder.`);
  } catch (error) {
    console.error("Could not load portfolio data:", error);
    setStatus(`Could not load projects: ${error.message}. Start the server with npm start.`);
  }
};

loadProjects();
