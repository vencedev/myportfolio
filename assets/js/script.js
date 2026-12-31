'use strict';

const isHttpUrl = (value) => {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch {
    return false;
  }
};

const setupAmbientCode = () => {
  const background = document.querySelector('.ambient-code');
  const codeTemplate = background?.querySelector('.ambient-code-track pre');
  if (!background || !codeTemplate) return;

  let renderedWidth = 0;
  let renderedHeight = 0;

  const render = () => {
    const width = background.clientWidth;
    const height = background.clientHeight;
    if (!width || !height || (width === renderedWidth && height === renderedHeight)) return;

    renderedWidth = width;
    renderedHeight = height;
    const columnCount = Math.ceil(width / 380);
    background.style.setProperty('--ambient-code-columns', columnCount);

    const columns = Array.from({ length: columnCount }, (_, index) => {
      const column = document.createElement('div');
      const track = document.createElement('div');
      const firstCodeBlock = codeTemplate.cloneNode(true);
      column.className = 'ambient-code-column';
      track.className = 'ambient-code-track';
      track.style.animationDelay = `${-index * 7}s`;
      track.append(firstCodeBlock);
      column.append(track);
      return { column, track, firstCodeBlock };
    });

    background.replaceChildren(...columns.map(({ column }) => column));
    const codeBlockHeight = columns[0].firstCodeBlock.getBoundingClientRect().height;
    if (!codeBlockHeight) {
      console.error('Could not measure the ambient code block.');
      return;
    }

    const copiesPerCycle = Math.ceil(height / codeBlockHeight) + 1;
    columns.forEach(({ track }) => {
      for (let copy = 1; copy < copiesPerCycle * 2; copy += 1) {
        track.append(codeTemplate.cloneNode(true));
      }
    });
  };

  if ('ResizeObserver' in window) {
    ambientCodeObserver = new ResizeObserver(render);
    ambientCodeObserver.observe(background);
  } else window.addEventListener('resize', render, { passive: true });
  render();
};

const setupContactForm = () => {
  const form = document.getElementById('contact-form');
  if (!form) return;

  const buttons = form.querySelectorAll('button[type="submit"], button:not([type]), input[type="submit"]');
  const status = form.querySelector('[data-form-status]');
  const fieldErrors = {
    'sender.fullName': 'Please use only letters, spaces, hyphens, apostrophes and periods.',
    'sender.email': 'Please enter a valid email address.'
  };
  let forminit;
  let sending = false;

  const errorText = (error) => {
    const field = error?.fieldName ?? /['"]([^'"]+)['"]/.exec(error?.message ?? '')?.[1];
    if (field && fieldErrors[field]) return fieldErrors[field];
    if (error?.error === 'TOO_MANY_REQUESTS') return 'Please wait a few seconds and try again.';
    return 'Something went wrong. Please try again.';
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending) return;

    const formData = new FormData(form);
    for (const name of ['fi-sender-fullName', 'fi-sender-firstName', 'fi-sender-lastName']) {
      const value = formData.get(name);
      if (typeof value === 'string') formData.set(name, value.replace(/[\u2018\u2019]/g, "'"));
    }

    status.classList.remove('is-success');
    status.textContent = 'Sending your message...';
    sending = true;
    buttons.forEach((button) => { button.disabled = true; });
    try {
      if (!forminit) forminit = new Forminit();
      const { data, error } = await forminit.submit('pc02obbgw1m', formData);
      if (error || typeof data?.hashId !== 'string') {
        console.error('Forminit:', error ?? data);
        status.textContent = errorText(error);
        return;
      }
      status.textContent = 'Message sent successfully!';
      status.classList.add('is-success');
    } catch (error) {
      console.error('Forminit:', error);
      status.textContent = 'Something went wrong. Please try again.';
    } finally {
      sending = false;
      buttons.forEach((button) => { button.disabled = false; });
    }
  });
};

const projectList = document.querySelector('[data-project-list]');
const projectStatus = document.querySelector('[data-project-status]');
const filterList = document.querySelector('[data-filter-list]');
const projectStory = document.querySelector('#project-story');
const storyTitle = document.querySelector('[data-story-title]');
const storyCategory = document.querySelector('[data-story-category]');
const storyDescription = document.querySelector('[data-story-description]');
const storyImage = document.querySelector('[data-story-image]');
const storyWebsite = document.querySelector('[data-story-website]');
const heroProjectImage = document.querySelector('[data-hero-project-image]');
const heroProjectTitle = document.querySelector('[data-hero-project-title]');
const rotationToggle = document.querySelector('[data-project-rotation]');
const openProjectDialogButton = document.querySelector('[data-open-project-dialog]');
const projectDialog = document.querySelector('[data-project-dialog]');
const dialogTitle = document.querySelector('[data-dialog-title]');
const dialogCategory = document.querySelector('[data-dialog-category]');
const dialogDescription = document.querySelector('[data-dialog-description]');
const dialogImage = document.querySelector('[data-dialog-image]');
const dialogImageLink = document.querySelector('[data-dialog-image-link]');
const dialogCount = document.querySelector('[data-dialog-count]');
const dialogWebsite = document.querySelector('[data-dialog-website]');

let projects = [];
let selectedProject = null;
let imageIndex = 0;
let activeCategory = 'all';
let rotationPaused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let rotationTimer;
let pageLenis;
let ambientCodeObserver;

const getVisibleProjects = () => activeCategory === 'all'
  ? projects
  : projects.filter((project) => project.category.toLocaleLowerCase() === activeCategory.toLocaleLowerCase());

const isWorkViewActive = () => window.location.hash === '#work' || window.location.hash === '#project-story';

const setupColorSchemeToggle = () => {
  const button = document.querySelector('[data-color-scheme-toggle]');
  if (!button) return;

  const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
  const themeColorMetas = [...document.querySelectorAll('meta[name="theme-color"]')];
  const systemScheme = window.matchMedia('(prefers-color-scheme: dark)');
  const storageKey = 'color-scheme';
  const getStoredScheme = () => {
    const scheme = document.documentElement.dataset.theme;
    return scheme === 'light' || scheme === 'dark' ? scheme : null;
  };
  const getCurrentScheme = () => getStoredScheme() ?? (systemScheme.matches ? 'dark' : 'light');

  const applyScheme = (scheme) => {
    if (scheme) {
      document.documentElement.dataset.theme = scheme;
      colorSchemeMeta.content = scheme;
    } else {
      delete document.documentElement.dataset.theme;
      colorSchemeMeta.content = 'light dark';
    }
    themeColorMetas.forEach((meta) => {
      meta.content = scheme
        ? scheme === 'dark' ? '#08120e' : '#f5f8f4'
        : meta.media.includes('dark') ? '#08120e' : '#f5f8f4';
    });
  };

  const persistScheme = (scheme) => {
    try {
      if (scheme) window.localStorage.setItem(storageKey, scheme);
      else window.localStorage.removeItem(storageKey);
    } catch (error) {
      console.warn('Unable to save the color scheme preference.', error);
    }
  };

  button.addEventListener('click', () => {
    const targetScheme = getCurrentScheme() === 'dark' ? 'light' : 'dark';
    const nextStoredScheme = targetScheme === (systemScheme.matches ? 'dark' : 'light')
      ? null
      : targetScheme;
    applyScheme(nextStoredScheme);
    persistScheme(nextStoredScheme);
  });

  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey && event.key !== null) return;
    if (event.key === null || event.newValue === null) applyScheme(null);
    else if (event.newValue === 'light' || event.newValue === 'dark') applyScheme(event.newValue);
    else console.warn('Ignoring an invalid saved color scheme.', event.newValue);
  });

  button.hidden = false;
};

const updateRotationToggle = () => {
  if (!rotationToggle) return;
  rotationToggle.hidden = getVisibleProjects().length < 2;
  rotationToggle.textContent = rotationPaused ? 'Start rotation' : 'Pause rotation';
  rotationToggle.setAttribute('aria-pressed', String(!rotationPaused));
};

const scheduleProjectRotation = () => {
  window.clearTimeout(rotationTimer);
  updateRotationToggle();
  if (rotationPaused || document.hidden || isWorkViewActive() || getVisibleProjects().length < 2) return;

  rotationTimer = window.setTimeout(() => {
    const visibleProjects = getVisibleProjects();
    if (document.hidden || isWorkViewActive() || visibleProjects.length < 2 || !selectedProject) return;

    const currentIndex = visibleProjects.findIndex((project) => project.id === selectedProject.id);
    selectProject(visibleProjects[(currentIndex + 1) % visibleProjects.length]);
    scheduleProjectRotation();
  }, 3_000);
};

const validProject = (project) => {
  if (!project || ['id', 'title', 'category', 'description'].some((key) => typeof project[key] !== 'string')) {
    throw new Error('The project data file has an invalid format.');
  }

  const websiteUrl = project.websiteUrl === undefined ? '' : project.websiteUrl;
  if (typeof websiteUrl !== 'string' || (websiteUrl && !isHttpUrl(websiteUrl))) {
    throw new Error(`Project "${project.title}" has an invalid website URL.`);
  }

  const images = Array.isArray(project.images)
    ? project.images
    : typeof project.image === 'string' && project.image
      ? [project.image]
      : [];
  if (!images.length || images.some((image) => typeof image !== 'string' || !image)) {
    throw new Error(`Project "${project.title}" has no valid images.`);
  }

  return { ...project, images, websiteUrl };
};

const setExternalLink = (link, url) => {
  if (url) {
    link.href = url;
    link.hidden = false;
  } else {
    link.removeAttribute('href');
    link.hidden = true;
  }
};

const renderDialogImage = () => {
  if (!selectedProject) return;

  const image = selectedProject.images[imageIndex];
  dialogImage.src = image;
  dialogImage.alt = `${selectedProject.title} screenshot ${imageIndex + 1}`;
  dialogImageLink.href = image;
  dialogCount.textContent = `${imageIndex + 1} / ${selectedProject.images.length}`;

  const hasMultipleImages = selectedProject.images.length > 1;
  document.querySelector('[data-dialog-previous]').hidden = !hasMultipleImages;
  document.querySelector('[data-dialog-next]').hidden = !hasMultipleImages;
};

const selectProject = (project) => {
  selectedProject = project;
  imageIndex = 0;
  projectStory.hidden = false;
  storyTitle.textContent = project.title;
  storyCategory.textContent = `· ${project.category}`;
  storyDescription.textContent = project.description;
  storyImage.src = project.images[0];
  storyImage.alt = `${project.title} interface preview`;
  setExternalLink(storyWebsite, project.websiteUrl);
  heroProjectImage.src = project.images[0];
  heroProjectImage.alt = `${project.title} project preview`;
  heroProjectTitle.textContent = project.title;

  projectList.querySelectorAll('[data-project-id]').forEach((card) => {
    if (card.dataset.projectId === project.id) card.setAttribute('aria-current', 'true');
    else card.removeAttribute('aria-current');
  });

  if (window.ScrollTrigger) window.ScrollTrigger.refresh();
};

const renderFilters = () => {
  const fragment = document.createDocumentFragment();
  const categories = [...new Set(projects.map((project) => project.category))];

  categories.forEach((category) => {
    const button = document.createElement('button');
    button.className = 'filter-button';
    button.type = 'button';
    button.dataset.filterCategory = category;
    button.setAttribute('aria-pressed', 'false');
    button.textContent = category;
    fragment.append(button);
  });

  filterList.append(fragment);
};

const applyFilter = (category, updateUrl = true) => {
  activeCategory = category;
  const matchingProjects = category === 'all'
    ? projects
    : projects.filter((project) => project.category.toLocaleLowerCase() === category.toLocaleLowerCase());

  filterList.querySelectorAll('[data-filter-category]').forEach((button) => {
    const isSelected = button.dataset.filterCategory.toLocaleLowerCase() === category.toLocaleLowerCase();
    button.classList.toggle('is-selected', isSelected);
    button.setAttribute('aria-pressed', String(isSelected));
  });

  if (updateUrl) {
    const url = new URL(window.location.href);
    if (category.toLocaleLowerCase() === 'all') url.searchParams.delete('category');
    else url.searchParams.set('category', category);
    window.history.replaceState(null, '', url);
  }

  projectList.querySelectorAll('[data-project-id]').forEach((card) => {
    card.hidden = !matchingProjects.some((project) => project.id === card.dataset.projectId);
  });

  if (matchingProjects.length) {
    if (!selectedProject || !matchingProjects.some((project) => project.id === selectedProject.id)) {
      selectProject(matchingProjects[0]);
    }
    projectStatus.textContent = `Showing ${matchingProjects.length} ${matchingProjects.length === 1 ? 'project' : 'projects'}.`;
  } else {
    projectStory.hidden = true;
    projectStatus.textContent = `No projects in ${category} yet.`;
  }

  scheduleProjectRotation();
};

const renderProjects = () => {
  const fragment = document.createDocumentFragment();

  projects.forEach((project) => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'project-card';
    link.href = '#project-story';
    link.dataset.projectId = project.id;
    link.setAttribute('aria-label', `View ${project.title} project details`);

    const imageFrame = document.createElement('div');
    imageFrame.className = 'project-card-image';
    const image = document.createElement('img');
    image.src = project.images[0];
    image.alt = `${project.title} project preview`;
    image.width = 1600;
    image.height = 970;
    image.loading = 'lazy';
    imageFrame.append(image);

    const content = document.createElement('div');
    content.className = 'project-card-content';
    const details = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = project.title;
    const category = document.createElement('p');
    category.textContent = project.category;
    details.append(title, category);

    const arrow = document.createElement('span');
    arrow.className = 'project-card-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    content.append(details, arrow);
    link.append(imageFrame, content);
    item.append(link);
    fragment.append(item);

    link.addEventListener('click', () => {
      selectProject(project);
      scheduleProjectRotation();
    });
  });

  projectList.replaceChildren(fragment);

  if (projects.length) {
    selectProject(projects[0]);
    renderFilters();
    const requestedCategory = new URLSearchParams(window.location.search).get('category');
    const initialCategory = projects.find((project) => (
      project.category.toLocaleLowerCase() === requestedCategory?.toLocaleLowerCase()
    ))?.category || 'all';
    applyFilter(initialCategory, false);
  } else {
    projectStory.hidden = true;
    projectStatus.textContent = 'No projects have been added yet.';
  }
};

const loadProjects = async () => {
  try {
    const response = await fetch('./portfolio-data.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`Request failed (${response.status}).`);

    const data = await response.json();
    if (!data || !Array.isArray(data.projects)) {
      throw new Error('The project data file has an invalid format.');
    }

    projects = data.projects.map(validProject);
    renderProjects();
  } catch (error) {
    console.error('Could not load portfolio projects:', error);
    projectStatus.textContent = 'Projects could not be loaded. Check portfolio-data.json and reload.';
  }
};

filterList.addEventListener('click', (event) => {
  const button = event.target instanceof Element ? event.target.closest('[data-filter-category]') : null;
  if (button) applyFilter(button.dataset.filterCategory);
});

rotationToggle.addEventListener('click', () => {
  rotationPaused = !rotationPaused;
  scheduleProjectRotation();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) window.clearTimeout(rotationTimer);
  else scheduleProjectRotation();
});

window.addEventListener('hashchange', scheduleProjectRotation);

window.addEventListener('pagehide', () => window.clearTimeout(rotationTimer), { once: true });

projectDialog.addEventListener('click', (event) => {
  if (event.target === projectDialog) projectDialog.close();
});

openProjectDialogButton.addEventListener('click', () => {
  if (typeof projectDialog.showModal !== 'function') {
    projectStatus.textContent = 'The project gallery is not supported in this browser.';
    console.error('This browser does not support the native dialog element.');
    return;
  }

  dialogTitle.textContent = selectedProject.title;
  dialogCategory.textContent = selectedProject.category;
  dialogDescription.textContent = selectedProject.description;
  setExternalLink(dialogWebsite, selectedProject.websiteUrl);
  renderDialogImage();
  projectDialog.showModal();
});

document.querySelector('[data-dialog-previous]').addEventListener('click', () => {
  imageIndex = (imageIndex - 1 + selectedProject.images.length) % selectedProject.images.length;
  renderDialogImage();
});

document.querySelector('[data-dialog-next]').addEventListener('click', () => {
  imageIndex = (imageIndex + 1) % selectedProject.images.length;
  renderDialogImage();
});

const setupNavigation = () => {
  const navigationLinks = [...document.querySelectorAll('[data-nav-link]')];
  const sections = navigationLinks
    .map((link) => document.querySelector(link.hash))
    .filter(Boolean);

  const scrollToSection = (target) => {
    const headerHeight = document.querySelector('.site-header').getBoundingClientRect().height;
    const targetRect = target.getBoundingClientRect();
    const visibleHeight = window.innerHeight - headerHeight;
    const centerOffset = Math.max(0, (visibleHeight - target.offsetHeight) / 2);
    const top = Math.max(0, window.scrollY + targetRect.top - headerHeight - centerOffset);

    if (pageLenis) {
      pageLenis.scrollTo(top, { duration: 0.8 });
    } else {
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      window.scrollTo({ top, behavior });
    }
  };

  document.addEventListener('click', (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
    if (!link || link.classList.contains('skip-link') || link.target === '_blank'
      || link.hasAttribute('download') || event.defaultPrevented || event.button !== 0
      || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;

    event.preventDefault();
    if (window.location.hash !== link.hash) window.history.pushState(null, '', link.hash);
    scrollToSection(target);
  });

  const scrollToCurrentHash = () => {
    const target = document.getElementById(window.location.hash.slice(1));
    if (target) scrollToSection(target);
  };

  window.addEventListener('load', scrollToCurrentHash, { once: true });
  window.addEventListener('popstate', scrollToCurrentHash);

  if (!('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver((entries) => {
    const current = entries
      .filter((entry) => entry.isIntersecting)
      .sort((first, second) => second.intersectionRatio - first.intersectionRatio)[0];
    if (!current) return;

    navigationLinks.forEach((link) => {
      if (link.hash === `#${current.target.id}`) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }, { rootMargin: '-25% 0px -65% 0px', threshold: [0, 0.2, 0.6] });

  sections.forEach((section) => observer.observe(section));
};

const setupTypewriter = () => {
  const output = document.querySelector('[data-typewriter]');
  if (!output || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const phrases = ['digital operations', 'n8n automation', 'practical web'];
  let phraseIndex = 0;
  let characterIndex = phrases[0].length;
  let deleting = true;
  let timeoutId;

  const tick = () => {
    if (deleting) {
      characterIndex -= 1;
      output.textContent = phrases[phraseIndex].slice(0, characterIndex);
      if (characterIndex === 0) {
        phraseIndex = (phraseIndex + 1) % phrases.length;
        deleting = false;
        timeoutId = window.setTimeout(tick, 300);
        return;
      }
    } else {
      const phrase = phrases[phraseIndex];
      characterIndex += 1;
      output.textContent = phrase.slice(0, characterIndex);
      if (characterIndex === phrase.length) {
        deleting = true;
        timeoutId = window.setTimeout(tick, 1200);
        return;
      }
    }

    timeoutId = window.setTimeout(tick, deleting ? 45 : 85);
  };

  timeoutId = window.setTimeout(tick, 1200);
  window.addEventListener('pagehide', () => window.clearTimeout(timeoutId), { once: true });
};

const setupHeadlineTypewriter = () => {
  const prefix = document.querySelector('[data-headline-prefix]');
  const highlight = document.querySelector('[data-headline-highlight]');
  if (!prefix || !highlight || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const plainText = prefix.textContent;
  const fullText = plainText + highlight.textContent;
  let characterIndex = 0;
  let timeoutId;

  const render = () => {
    prefix.textContent = fullText.slice(0, Math.min(characterIndex, plainText.length));
    highlight.textContent = fullText.slice(plainText.length, characterIndex);
  };

  const tick = () => {
    characterIndex += 1;
    render();
    if (characterIndex < fullText.length) timeoutId = window.setTimeout(tick, 55);
  };

  render();
  timeoutId = window.setTimeout(tick, 180);
  window.addEventListener('pagehide', () => {
    window.clearTimeout(timeoutId);
    characterIndex = fullText.length;
    render();
  }, { once: true });
};

const setupMotion = () => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.gsap || !window.ScrollTrigger || !window.Lenis) {
    console.error('Portfolio motion dependencies failed to load.');
    return;
  }

  const { gsap, ScrollTrigger, Lenis } = window;
  gsap.registerPlugin(ScrollTrigger);

  pageLenis = new Lenis({ autoRaf: false, anchors: false });
  pageLenis.on('scroll', ScrollTrigger.update);

  const tick = (time) => pageLenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  gsap.fromTo('[data-motion="hero"]',
    { autoAlpha: 0, y: 20 },
    { autoAlpha: 1, y: 0, duration: 0.7, stagger: 0.12, ease: 'power2.out', clearProps: 'all' });

  document.querySelectorAll('[data-reveal]').forEach((element) => {
    gsap.fromTo(element,
      { autoAlpha: 0, y: 16 },
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.55,
        ease: 'power2.out',
        clearProps: 'all',
        scrollTrigger: { trigger: element, start: 'top 88%', once: true }
      });
  });

  document.querySelectorAll('[data-tools-reveal]').forEach((container) => {
    gsap.fromTo(container.querySelectorAll('[data-tool-reveal]'),
      {
        autoAlpha: 0.2,
        x: (index) => index % 2 ? 24 : -24,
        y: 28,
        rotationX: 12,
        scale: 0.94,
        transformPerspective: 800
      },
      {
        autoAlpha: 1,
        x: 0,
        y: 0,
        rotationX: 0,
        scale: 1,
        stagger: 0.08,
        ease: 'none',
        scrollTrigger: { trigger: container, start: 'top 94%', end: 'center 48%', scrub: 0.6 }
      });
  });

  document.querySelectorAll('[data-scroll-3d]').forEach((element, index) => {
      gsap.fromTo(element,
        { transformPerspective: 900, rotationX: 7, rotationY: index % 2 ? -4 : 4, z: -18 },
        {
          rotationX: 0,
          rotationY: 0,
          z: 0,
          ease: 'none',
          scrollTrigger: { trigger: element, start: 'top 92%', end: 'center 58%', scrub: 0.8 }
        });
  });

  document.fonts.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
  window.addEventListener('pagehide', () => {
    gsap.ticker.remove(tick);
    pageLenis.destroy();
    pageLenis = null;
    ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
  }, { once: true });
};

document.querySelector('[data-current-year]').textContent = String(new Date().getFullYear());
setupAmbientCode();
setupContactForm();
setupColorSchemeToggle();
setupNavigation();
setupTypewriter();
setupHeadlineTypewriter();
loadProjects();
setupMotion();
