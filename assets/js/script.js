'use strict';



// element toggle function
const elementToggleFunc = function (elem) {
  if (!elem) return;
  elem.classList.toggle("active");
};



// sidebar variables
const sidebar = document.querySelector("[data-sidebar]");
const sidebarBtn = document.querySelector("[data-sidebar-btn]");

if (sidebar && sidebarBtn) {
  sidebarBtn.addEventListener("click", function () { elementToggleFunc(sidebar); });
}



// testimonials variables
const testimonialsItem = document.querySelectorAll("[data-testimonials-item]");
const modalContainer = document.querySelector("[data-modal-container]");
const modalCloseBtn = document.querySelector("[data-modal-close-btn]");
const overlay = document.querySelector("[data-overlay]");

// modal variable
const modalImg = document.querySelector("[data-modal-img]");
const modalTitle = document.querySelector("[data-modal-title]");
const modalText = document.querySelector("[data-modal-text]");

if (modalContainer && overlay) {
  // modal toggle function
  const testimonialsModalFunc = function () {
    modalContainer.classList.toggle("active");
    overlay.classList.toggle("active");
  };

  // add click event to all modal items
  for (let i = 0; i < testimonialsItem.length; i++) {
    testimonialsItem[i].addEventListener("click", function () {
      if (!modalImg || !modalTitle || !modalText) return;

      const avatar = this.querySelector("[data-testimonials-avatar]");
      const title = this.querySelector("[data-testimonials-title]");
      const text = this.querySelector("[data-testimonials-text]");

      if (!avatar || !title || !text) return;

      modalImg.src = avatar.src;
      modalImg.alt = avatar.alt;
      modalTitle.innerHTML = title.innerHTML;
      modalText.innerHTML = text.innerHTML;

      testimonialsModalFunc();
    });
  }

  // add click event to modal close button
  if (modalCloseBtn) {
    modalCloseBtn.addEventListener("click", testimonialsModalFunc);
  }

  overlay.addEventListener("click", testimonialsModalFunc);
}

const isHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
  } catch {
    return false;
  }
};

const projectList = document.querySelector("[data-project-list]");
const projectStatus = document.querySelector("[data-project-status]");
const projectModalContainer = document.querySelector("[data-project-modal-container]");
const projectModalCloseBtn = document.querySelector("[data-project-modal-close-btn]");
const projectOverlay = document.querySelector("[data-project-overlay]");
const projectModalImg = document.querySelector("[data-project-modal-img]");
const projectModalImageLink = document.querySelector("[data-project-modal-image-link]");
const projectModalTitle = document.querySelector("[data-project-modal-title]");
const projectModalWebsite = document.querySelector("[data-project-modal-website]");
const projectModalDescription = document.querySelector("[data-project-modal-description]");
const projectDescriptionToggle = document.querySelector("[data-project-description-toggle]");
const projectModalPrev = document.querySelector("[data-project-modal-prev]");
const projectModalNext = document.querySelector("[data-project-modal-next]");
const projectModalCount = document.querySelector("[data-project-modal-count]");

if (projectModalContainer && projectOverlay) {
  let modalImages = [];
  let modalImageIndex = 0;

  const projectModalFunc = function () {
    projectModalContainer.classList.toggle("active");
    projectOverlay.classList.toggle("active");
  };

  const showModalImage = () => {
    const imagePath = modalImages[modalImageIndex];
    projectModalImg.src = imagePath;
    projectModalImageLink.href = imagePath;
    projectModalImg.alt = `${projectModalTitle.textContent} image ${modalImageIndex + 1}`;
    projectModalCount.textContent = modalImages.length > 1
      ? `${modalImageIndex + 1} / ${modalImages.length}`
      : "";
    projectModalPrev.hidden = modalImages.length < 2;
    projectModalNext.hidden = modalImages.length < 2;
  };

  if (projectModalCloseBtn) {
    projectModalCloseBtn.addEventListener("click", projectModalFunc);
  }

  projectOverlay.addEventListener("click", projectModalFunc);
  projectModalPrev.addEventListener("click", () => {
    modalImageIndex = (modalImageIndex - 1 + modalImages.length) % modalImages.length;
    showModalImage();
  });
  projectModalNext.addEventListener("click", () => {
    modalImageIndex = (modalImageIndex + 1) % modalImages.length;
    showModalImage();
  });

  projectDescriptionToggle.addEventListener("click", () => {
    const expanded = projectModalDescription.classList.toggle("is-expanded");
    projectDescriptionToggle.setAttribute("aria-expanded", String(expanded));
    projectDescriptionToggle.textContent = expanded ? "View less" : "View more";
  });

  const renderProjects = (projects) => {
    const fragment = document.createDocumentFragment();

    projects.forEach((project) => {
      const item = document.createElement("li");
      item.className = "project-item active";
      item.dataset.filterItem = "";
      item.dataset.category = project.category.toLowerCase();

      const link = document.createElement("a");
      link.href = "#";

      const figure = document.createElement("figure");
      figure.className = "project-img";
      const iconBox = document.createElement("div");
      iconBox.className = "project-item-icon-box";
      const icon = document.createElement("ion-icon");
      icon.name = "eye-outline";
      iconBox.append(icon);

      const image = document.createElement("img");
      image.src = project.images[0];
      image.alt = project.title;
      image.loading = "lazy";
      figure.append(iconBox, image);

      const title = document.createElement("h3");
      title.className = "project-title";
      title.textContent = project.title;

      const category = document.createElement("p");
      category.className = "project-category";
      category.textContent = project.category;

      link.append(figure, title, category);
      item.append(link);
      fragment.append(item);

      link.addEventListener("click", function (event) {
        event.preventDefault();
        if (!projectModalImg || !projectModalTitle || !projectModalDescription) return;

        modalImages = project.images;
        modalImageIndex = 0;
        projectModalTitle.textContent = project.title;
        projectModalWebsite.hidden = !project.websiteUrl;
        if (project.websiteUrl) projectModalWebsite.href = project.websiteUrl;
        else projectModalWebsite.removeAttribute("href");
        projectModalDescription.textContent = project.description;
        projectModalDescription.hidden = !project.description;
        projectModalDescription.classList.remove("is-expanded");
        projectDescriptionToggle.hidden = true;
        projectDescriptionToggle.textContent = "View more";
        projectDescriptionToggle.setAttribute("aria-expanded", "false");
        showModalImage();
        projectModalContainer.classList.add("active");
        projectOverlay.classList.add("active");
        requestAnimationFrame(() => {
          const descriptionIsScrollable = !projectModalDescription.hidden &&
            projectModalDescription.scrollHeight > projectModalDescription.clientHeight + 1;
          projectDescriptionToggle.hidden = !descriptionIsScrollable;
          if (descriptionIsScrollable) projectModalDescription.tabIndex = 0;
          else projectModalDescription.removeAttribute("tabindex");
        });
      });
    });

    projectList.replaceChildren(fragment);
    filterItems = projectList.querySelectorAll("[data-filter-item]");
    filterFunc("all");
  };

  const loadProjects = async () => {
    try {
      const response = await fetch("./portfolio-data.json", { cache: "no-store" });
      if (!response.ok) throw new Error(`Request failed (${response.status}).`);

      const data = await response.json();
      if (!Array.isArray(data.projects)) {
        throw new Error("The project data file has an invalid format.");
      }

      data.projects = data.projects.map((project) => {
        if (!project || ["id", "title", "category", "description"].some(
          (key) => typeof project[key] !== "string"
        )) {
          throw new Error("The project data file has an invalid format.");
        }
        const websiteUrl = project.websiteUrl === undefined ? "" : project.websiteUrl;
        if (typeof websiteUrl !== "string" || (websiteUrl && !isHttpUrl(websiteUrl))) {
          throw new Error(`Project "${project.title}" has an invalid website URL.`);
        }
        const images = Array.isArray(project.images)
          ? project.images
          : typeof project.image === "string" && project.image ? [project.image] : [];
        if (!images.length || images.some((image) => typeof image !== "string")) {
          throw new Error(`Project "${project.title}" has no valid images.`);
        }
        return { ...project, images, websiteUrl };
      });

      renderProjects(data.projects);
      if (projectStatus) projectStatus.textContent = "";
    } catch (error) {
      console.error("Could not load portfolio projects:", error);
      if (projectStatus) projectStatus.textContent = "Projects could not be loaded. Check portfolio-data.json and reload.";
    }
  };

  if (projectList) loadProjects();
}

// custom select variables
const select = document.querySelector("[data-select]");
const selectItems = document.querySelectorAll("[data-select-item]");
const selectValue = document.querySelector("[data-selecct-value]");
const filterBtn = document.querySelectorAll("[data-filter-btn]");

if (select) {
  select.addEventListener("click", function () { elementToggleFunc(this); });
}

if (select && selectValue) {
  // add event in all select items
  for (let i = 0; i < selectItems.length; i++) {
    selectItems[i].addEventListener("click", function () {
      let selectedValue = this.innerText.toLowerCase();
      selectValue.innerText = this.innerText;
      elementToggleFunc(select);
      filterFunc(selectedValue);
    });
  }
}

// filter variables
let filterItems = document.querySelectorAll("[data-filter-item]");

const filterFunc = function (selectedValue) {
  for (let i = 0; i < filterItems.length; i++) {
    if (selectedValue === "all") {
      filterItems[i].classList.add("active");
    } else if (selectedValue === filterItems[i].dataset.category) {
      filterItems[i].classList.add("active");
    } else {
      filterItems[i].classList.remove("active");
    }
  }
};

if (filterBtn.length) {
  // add event in all filter button items for large screen
  let lastClickedBtn = filterBtn[0];

  for (let i = 0; i < filterBtn.length; i++) {
    filterBtn[i].addEventListener("click", function () {
      let selectedValue = this.innerText.toLowerCase();
      if (selectValue) {
        selectValue.innerText = this.innerText;
      }
      filterFunc(selectedValue);

      lastClickedBtn.classList.remove("active");
      this.classList.add("active");
      lastClickedBtn = this;
    });
  }
}



// contact form variables
const form = document.querySelector("[data-form]");
const formInputs = document.querySelectorAll("[data-form-input]");
const formBtn = document.querySelector("[data-form-btn]");

if (form && formBtn) {
  // add event to all form input field
  for (let i = 0; i < formInputs.length; i++) {
    formInputs[i].addEventListener("input", function () {
      // check form validation
      if (form.checkValidity()) {
        formBtn.removeAttribute("disabled");
      } else {
        formBtn.setAttribute("disabled", "");
      }
    });
  }

  form.addEventListener("submit", function (event) {
    if (!form.checkValidity()) {
      event.preventDefault();
      form.reportValidity();
    }
  });
}



// page navigation variables
const navigationLinks = document.querySelectorAll("[data-nav-link]");
const pages = document.querySelectorAll("[data-page]");

if (navigationLinks.length && pages.length) {
  // add event to all nav link
  for (let i = 0; i < navigationLinks.length; i++) {
    navigationLinks[i].addEventListener("click", function () {
      const selectedPage = this.textContent.trim().toLowerCase();

      navigationLinks.forEach((link) => {
        link.classList.toggle("active", link === this);
      });

      pages.forEach((page) => {
        const pageName = page.dataset.page?.toLowerCase();
        page.classList.toggle("active", pageName === selectedPage);
      });

      window.scrollTo(0, 0);
    });
  }
}