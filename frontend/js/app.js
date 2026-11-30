
const API = '/api';

let token = localStorage.getItem('skillswap_token') || '';
let currentUser = null;
let activeRole = localStorage.getItem('skillswap_active_role') || 'learner';
let mentorsCache = [];
let notificationCache = [];

const $ = id => document.getElementById(id);

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
}[char]));

const initials = name =>
    (name || 'S').split(/\s+/).slice(0, 2)
        .map(word => word[0]).join('').toUpperCase();

const dateFmt = date =>
    new Date(date).toLocaleString([], {
        dateStyle: 'medium',
        timeStyle: 'short'
    });

const localDateTime = date => {
    const d = new Date(date);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString().slice(0, 16);
};

const splitSkills = value =>
    String(value || '').split(',').map(x => x.trim()).filter(Boolean);

function hasRole(role) {
    return Array.isArray(currentUser?.roles)
        ? currentUser.roles.includes(role)
        : currentUser?.role === role;
}

function setActiveRole(role) {
    if (!['mentor', 'learner'].includes(role) || !hasRole(role)) {
        return;
    }

    activeRole = role;
    localStorage.setItem('skillswap_active_role', role);

    userUI();
    loadDashboardData();
    nav('home');
}

async function api(path, options = {}) {
    const response = await fetch(API + path, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(options.headers || {})
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data.message || `Request failed (${response.status})`);
    }

    return data;
}

function toast(message) {
    const element = $('toast');
    if (!element) return;

    element.textContent = message;
    element.classList.add('show');

    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => {
        element.classList.remove('show');
    }, 3500);
}

function saveToken(value) {
    token = value;
    localStorage.setItem('skillswap_token', value);
}

function authTab(tab) {
    document.querySelectorAll('[data-auth]').forEach(button => {
        button.classList.toggle('active', button.dataset.auth === tab);
    });

    $('loginForm').classList.toggle('hidden', tab !== 'login');
    $('registerForm').classList.toggle('hidden', tab !== 'register');
}

function logout() {
    token = '';
    currentUser = null;

    localStorage.removeItem('skillswap_token');
    localStorage.removeItem('skillswap_active_role');

    $('app').classList.add('hidden');
    $('authScreen').classList.remove('hidden');
}

document.querySelectorAll('[data-auth]').forEach(button => {
    button.onclick = () => authTab(button.dataset.auth);
});

$('logoutBtn').onclick = logout;

$('forgotBtn').onclick = () => {
    $('forgotModal').classList.add('open');
};

$('forgotForm').onsubmit = async event => {
    event.preventDefault();

    try {
        const data = await api('/auth/forgot-password', {
            method: 'POST',
            body: JSON.stringify({
                email: $('forgotEmail').value
            })
        });

        $('forgotResult').textContent =
            data.resetLink
                ? `${data.message} ${data.resetLink}`
                : data.message;
    } catch (error) {
        toast(error.message);
    }
};

const resetToken = new URLSearchParams(location.search).get('token');

if (resetToken) {
    $('loginForm').classList.add('hidden');
    $('registerForm').classList.add('hidden');
    $('resetForm').classList.remove('hidden');

    $('resetForm').onsubmit = async event => {
        event.preventDefault();

        try {
            const data = await api('/auth/reset-password', {
                method: 'POST',
                body: JSON.stringify({
                    token: resetToken,
                    password: $('resetPassword').value
                })
            });

            toast(data.message);
            history.replaceState({}, '', '/');
            $('resetForm').classList.add('hidden');
            $('loginForm').classList.remove('hidden');
        } catch (error) {
            toast(error.message);
        }
    };
}

// LOGIN
$('loginForm').onsubmit = async event => {
    event.preventDefault();

    try {
        const data = await api('/auth/login', {
            method: 'POST',
            body: JSON.stringify({
                email: $('loginEmail').value.trim(),
                password: $('loginPassword').value
            })
        });

        saveToken(data.token);
        currentUser = data.user;

        activeRole = localStorage.getItem('skillswap_active_role') || 'learner';

        if (!hasRole(activeRole)) {
            activeRole = hasRole('learner') ? 'learner' : 'mentor';
        }

        await startApp();
        toast('Welcome back!');
    } catch (error) {
        toast(error.message);
    }
};

// REGISTER
$('registerForm').onsubmit = async event => {
    event.preventDefault();

    try {
        const data = await api('/auth/register', {
            method: 'POST',
            body: JSON.stringify({
                name: $('regName').value.trim(),
                email: $('regEmail').value.trim(),
                password: $('regPassword').value,
                course: $('regCourse').value.trim(),
                year: $('regYear').value,
                teachSkills: splitSkills($('regTeach').value),
                learnSkills: splitSkills($('regLearn').value),
                roles: ['mentor', 'learner']
            })
        });

        saveToken(data.token);
        currentUser = data.user;

        activeRole = 'learner';
        localStorage.setItem('skillswap_active_role', activeRole);

        await startApp();
        toast('Account created! Your welcome credits are ready.');
    } catch (error) {
        toast(error.message);
    }
};

// ROLE SWITCHER
function addRoleSwitcher() {
    const topActions = document.querySelector('.top-actions');
    if (!topActions || $('roleSwitcher')) return;

    const wrapper = document.createElement('div');
    wrapper.id = 'roleSwitcher';
    wrapper.style.display = 'flex';
    wrapper.style.gap = '6px';
    wrapper.style.alignItems = 'center';

    wrapper.innerHTML = `
        <button type="button" class="btn small outline" data-role="mentor">
            Mentor
        </button>
        <button type="button" class="btn small outline" data-role="learner">
            Learner
        </button>
    `;

    const notificationButton = $('notificationBtn');
    topActions.insertBefore(wrapper, notificationButton);

    wrapper.querySelectorAll('[data-role]').forEach(button => {
        button.onclick = () => setActiveRole(button.dataset.role);
    });
}

function updateRoleSwitcher() {
    document.querySelectorAll('#roleSwitcher [data-role]').forEach(button => {
        const role = button.dataset.role;

        button.classList.toggle('primary', activeRole === role);
        button.classList.toggle('outline', activeRole !== role);
        button.disabled = !hasRole(role);
        button.style.opacity = hasRole(role) ? '1' : '0.45';
    });
}

// USER INTERFACE
function userUI() {
    const user = currentUser;
    if (!user) return;

    const isMentor = activeRole === 'mentor';

    addRoleSwitcher();
    updateRoleSwitcher();

    $('welcomeTitle').textContent =
        `Hey ${user.name.split(' ')[0]}, ready to grow? ✳`;

    $('sideName').textContent = user.name;
    $('sideInitials').textContent = initials(user.name);
    $('sideCourse').textContent =
        isMentor ? 'Mentor workspace' : 'Learner workspace';

    $('topUser').textContent = user.name;
    $('profileEmail').textContent = user.email;

    $('profileName').value = user.name || '';
    $('profileCourse').value = user.course || '';
    $('profileYear').value = user.year || '1st year';
    $('profileBio').value = user.bio || '';

    $('profileTeach').value = (user.teachSkills || []).join(', ');
    $('profileLearn').value = (user.learnSkills || []).join(', ');
    $('profileAvailability').value = user.availability || 'Flexible';

    $('profileTeachWrap').classList.toggle('hidden', !isMentor);
    $('profileLearnWrap').classList.toggle('hidden', isMentor);

    $('dashboardRoleLabel').textContent =
        isMentor ? 'MENTOR DASHBOARD' : 'LEARNER DASHBOARD';

    $('dashboardRoleDescription').textContent = isMentor
        ? 'Manage your teaching availability, review requests and earn credits.'
        : 'Discover mentors, book sessions and use your credits to learn.';

    $('homeMentorsSection').classList.toggle('hidden', isMentor);

    document.querySelector('.hero .lime-btn')
        .classList.toggle('hidden', isMentor);

    document.querySelector('.hero h2').innerHTML = isMentor
        ? 'Share what you know.<br>Earn credits by teaching.'
        : 'Your skills are worth sharing.<br>Your curiosity is worth investing in.';

    document.querySelector('.hero p').textContent = isMentor
        ? 'Publish your free time, review learner requests and help someone build a new skill.'
        : 'Swap what you know for what you want to learn. No money needed — just skills, time, and teamwork.';

    $('dashboardRolePanel').innerHTML = isMentor
        ? `
            <div class="panel" style="margin:16px 0">
                <h2>Mentor workspace</h2>
                <p class="muted">Publish your available slots and review learner requests.</p>
                <button class="btn primary" data-view="sessions">Manage slots & requests</button>
                <button class="btn outline" data-view="profile">Edit profile</button>
            </div>
        `
        : `
            <div class="panel" style="margin:16px 0">
                <h2>Learner workspace</h2>
                <p class="muted">Find mentors and request available learning sessions.</p>
                <button class="btn primary" data-view="discover">Discover mentors</button>
                <button class="btn outline" data-view="profile">Edit profile</button>
            </div>
        `;

    $('roleWorkspace').innerHTML = isMentor
        ? `
            <div class="panel" style="margin:18px 0">
                <h2>Mentor workspace</h2>
                <p class="muted">Create slots when you are available to teach.</p>

                <form id="slotForm" class="form-grid">
                    <label>Topic
                        <input name="topic" required placeholder="Programming">
                    </label>

                    <label>Skill
                        <input name="subtopic" required placeholder="Python">
                    </label>

                    <label>Date & time
                        <input name="startsAt" type="datetime-local" required>
                    </label>

                    <label>Duration (minutes)
                        <input name="durationMinutes" type="number" value="60" min="15" required>
                    </label>

                    <label>Credits
                        <input name="credits" type="number" value="15" min="1" required>
                    </label>

                    <label>Mode
                        <select name="mode">
                            <option>Online</option>
                            <option>In person</option>
                        </select>
                    </label>

                    <label class="full">Location
                        <input name="location" placeholder="Optional">
                    </label>

                    <button class="btn primary full" type="submit">
                        Publish available slot
                    </button>
                </form>

                <h3>Your available slots</h3>
                <div id="mySlots">Loading...</div>

                <h3>Requests from learners</h3>
                <div id="mentorRequests">Loading...</div>
            </div>
        `
        : `
            <div class="panel" style="margin:18px 0">
                <h2>Learner workspace</h2>
                <p class="muted">
                    Browse mentors and request one of their available slots.
                    The mentor must approve your request.
                </p>
            </div>
        `;

    $('homeMentorsSection').classList.toggle('hidden', isMentor);

    document.querySelectorAll('[data-view="discover"]').forEach(button => {
        button.classList.toggle('hidden', isMentor);
    });

    const bookButton = document.querySelector('#sessions [data-view="discover"]');
    if (bookButton) bookButton.classList.toggle('hidden', isMentor);

    document.querySelectorAll('#dashboardRolePanel [data-view]').forEach(button => {
        button.onclick = () => nav(button.dataset.view);
    });

    if (isMentor) {
        initMentorWorkspace();
    }

    updateRoleSwitcher();
}

// START APPLICATION
async function startApp() {
    $('authScreen').classList.add('hidden');
    $('app').classList.remove('hidden');

    userUI();
    await loadDashboardData();
}

async function loadDashboardData() {
    await Promise.allSettled([
        loadStats(),
        loadSessions(),
        loadWallet(),
        loadMentors(),
        loadProjects(),
        loadNotifications()
    ]);

    if (activeRole === 'mentor') {
        await renderMentorSlots();
    }
}

// NAVIGATION
function nav(view) {
    if (view === 'discover' && activeRole === 'mentor') {
        toast('Switch to Learner mode to discover mentors.');
        return;
    }

    document.querySelectorAll('.view').forEach(section => {
        section.classList.toggle('active', section.id === view);
    });

    document.querySelectorAll('[data-view]').forEach(button => {
        button.classList.toggle('active', button.dataset.view === view);
    });

    $('crumb').textContent = view.charAt(0).toUpperCase() + view.slice(1);

    if (view === 'discover') loadMentors();
    if (view === 'sessions') loadSessions();
    if (view === 'wallet') loadWallet();
    if (view === 'teams') loadProjects();
}

document.querySelectorAll('[data-view]').forEach(button => {
    button.addEventListener('click', event => {
        event.preventDefault();
        nav(button.dataset.view);
    });
});

// STATISTICS
async function loadStats() {
    try {
        const data = await api('/users/me/stats');

        $('upcomingCount').textContent = data.upcoming ?? 0;
        $('completedCount').textContent = data.completed ?? 0;
        $('skillCount').textContent = data.skills ?? 0;
    } catch (error) {
        console.error('Stats:', error.message);
    }
}

// DISCOVER MENTORS
async function loadMentors() {
    if (activeRole !== 'learner') return;

    try {
        const query = $('mentorSearch').value.trim();

        const data = await api(
            '/mentors' + (query ? '?q=' + encodeURIComponent(query) : '')
        );

        mentorsCache = data.mentors || [];

        const html = mentorsCache.map(mentor => `
            <article class="person-card">
                <div class="person-top">
                    <div class="big-avatar">${esc(initials(mentor.name))}</div>
                    <div>
                        <div class="person-name">${esc(mentor.name)}</div>
                        <div class="person-meta">${esc(mentor.course || 'Mentor')}</div>
                    </div>
                    <div class="rating">★ ${Number(mentor.rating || 5).toFixed(1)}</div>
                </div>

                <div class="skill-label">Can teach</div>

                <div class="tags">
                    ${(mentor.teachSkills || []).map(skill =>
                        `<span class="tag">${esc(skill)}</span>`
                    ).join('')}
                </div>

                <div class="person-foot">
                    <small>${mentor.sessionsTaught || 0} sessions taught</small>
                    <button class="btn primary" data-book="${mentor._id}">
                        View available slots
                    </button>
                </div>
            </article>
        `).join('');

        $('mentorGrid').innerHTML =
            html || '<div class="empty">No mentors match your search.</div>';

        $('homeMentors').innerHTML =
            mentorsCache.slice(0, 3).map(mentor => `
                <article class="person-card">
                    <div class="person-top">
                        <div class="big-avatar">${esc(initials(mentor.name))}</div>
                        <div>
                            <div class="person-name">${esc(mentor.name)}</div>
                            <div class="person-meta">${esc(mentor.course || 'Mentor')}</div>
                        </div>
                    </div>
                    <div class="tags">
                        ${(mentor.teachSkills || []).slice(0, 4).map(skill =>
                            `<span class="tag">${esc(skill)}</span>`
                        ).join('')}
                    </div>
                    <button class="btn primary" data-book="${mentor._id}">
                        View slots
                    </button>
                </article>
            `).join('') || '<div class="empty">No mentors available yet.</div>';

        document.querySelectorAll('[data-book]').forEach(button => {
            button.onclick = () => openBooking(button.dataset.book);
        });
    } catch (error) {
        $('mentorGrid').textContent = error.message;
    }
}

$('searchMentors').onclick = loadMentors;

$('mentorSearch').addEventListener('keydown', event => {
    if (event.key === 'Enter') loadMentors();
});

// LEARNER BOOKING
async function openBooking(mentorId) {
    try {
        const mentor = mentorsCache.find(item => item._id === mentorId);

        $('bookingMentorId').value = mentorId;
        $('bookingMentorLabel').textContent =
            mentor ? `Learning with ${mentor.name}` : 'Choose an available slot';

        const data = await api('/slots?mentorId=' + encodeURIComponent(mentorId));
        const slots = data.slots || [];

        $('bookingSlot').innerHTML =
            '<option value="">Choose a slot</option>' +
            slots.map(slot => `
                <option value="${slot._id}" data-credits="${slot.credits}">
                    ${esc(slot.subtopic)} — ${dateFmt(slot.startsAt)}
                    (${slot.credits} credits)
                </option>
            `).join('');

        $('bookingCostLabel').textContent =
            slots.length
                ? 'Choose a slot to view its credit cost.'
                : 'This mentor has no available slots right now.';

        $('bookingModal').classList.add('open');
    } catch (error) {
        toast(error.message);
    }
}

$('bookingSlot').onchange = () => {
    const option = $('bookingSlot').selectedOptions[0];
    const credits = option?.dataset.credits;

    $('bookingCostLabel').textContent = credits
        ? `This session costs ${credits} credits.`
        : 'Choose a slot to view its credit cost.';
};

$('bookingForm').onsubmit = async event => {
    event.preventDefault();

    try {
        const slotId = $('bookingSlot').value;
        if (!slotId) return toast('Please choose an available slot.');

        const data = await api('/sessions', {
            method: 'POST',
            body: JSON.stringify({ slotId })
        });

        $('bookingModal').classList.remove('open');
        toast(data.message || 'Session request sent.');

        await Promise.all([
            loadSessions(),
            loadWallet(),
            loadNotifications()
        ]);
    } catch (error) {
        toast(error.message);
    }
};

// MENTOR SLOT MANAGEMENT
function initMentorWorkspace() {
    const form = $('slotForm');
    if (!form) return;

    form.onsubmit = async event => {
        event.preventDefault();

        const values = new FormData(form);

        const payload = {
            topic: values.get('topic'),
            subtopic: values.get('subtopic'),
            startsAt: new Date(values.get('startsAt')).toISOString(),
            durationMinutes: Number(values.get('durationMinutes')),
            credits: Number(values.get('credits')),
            mode: values.get('mode'),
            location: values.get('location')
        };

        try {
            const data = await api('/slots', {
                method: 'POST',
                body: JSON.stringify(payload)
            });

            toast(data.message || 'Your slot has been published.');
            form.reset();

            await renderMentorSlots();
        } catch (error) {
            toast(error.message);
        }
    };
}

async function renderMentorSlots() {
    if (activeRole !== 'mentor') return;

    try {
        const data = await api('/slots?mine=true');
        const slots = data.slots || [];

        $('mySlots').innerHTML = slots.length
            ? slots.map(slot => `
                <div class="session-row">
                    <div class="row-info">
                        <b>${esc(slot.subtopic)} — ${esc(slot.topic)}</b>
                        <small>
                            ${dateFmt(slot.startsAt)} · ${slot.durationMinutes} min ·
                            ${slot.credits} credits · ${esc(slot.status)}
                        </small>
                    </div>

                    ${slot.status === 'available' ? `
                        <button class="btn small outline" data-edit-slot="${slot._id}">
                            Edit
                        </button>
                        <button class="btn small danger" data-del-slot="${slot._id}">
                            Delete
                        </button>
                    ` : ''}
                </div>
            `).join('')
            : '<div class="empty">You have not published any slots yet.</div>';

        document.querySelectorAll('[data-edit-slot]').forEach(button => {
            button.onclick = async () => {
                const slot = slots.find(item => item._id === button.dataset.editSlot);
                if (!slot) return;

                const topic = prompt('Topic', slot.topic);
                if (topic === null) return;

                const subtopic = prompt('Skill', slot.subtopic);
                if (subtopic === null) return;

                const date = prompt(
                    'Date and time (YYYY-MM-DDTHH:mm)',
                    localDateTime(slot.startsAt)
                );
                if (date === null) return;

                const credits = prompt('Credits', slot.credits);
                if (credits === null) return;

                try {
                    await api('/slots/' + slot._id, {
                        method: 'PATCH',
                        body: JSON.stringify({
                            topic,
                            subtopic,
                            startsAt: new Date(date).toISOString(),
                            credits: Number(credits)
                        })
                    });

                    toast('Slot updated.');
                    await renderMentorSlots();
                } catch (error) {
                    toast(error.message);
                }
            };
        });

        document.querySelectorAll('[data-del-slot]').forEach(button => {
            button.onclick = async () => {
                if (!confirm('Delete this available slot?')) return;

                try {
                    await api('/slots/' + button.dataset.delSlot, {
                        method: 'DELETE'
                    });

                    toast('Slot deleted.');
                    await renderMentorSlots();
                } catch (error) {
                    toast(error.message);
                }
            };
        });

        await loadMentorRequests();
    } catch (error) {
        $('mySlots').textContent = error.message;
    }
}

async function loadMentorRequests() {
    try {
        const data = await api('/sessions');

        const requests = (data.sessions || []).filter(session =>
            ['pending', 'reschedule_requested'].includes(session.status)
        );

        $('mentorRequests').innerHTML = requests.length
            ? requests.map(session => `
                <div class="session-row">
                    <div class="row-info">
                        <b>${esc(session.learner?.name || 'Learner')}
                            wants to learn ${esc(session.subtopic)}</b>
                        <small>
                            ${dateFmt(session.requestedTime || session.scheduledAt)}
                            · ${session.credits} credits
                            · ${esc(session.status)}
                        </small>
                    </div>

                    <button class="btn primary small" data-accept="${session._id}">
                        Accept
                    </button>

                    <button class="btn small danger" data-reject="${session._id}">
                        Decline
                    </button>
                </div>
            `).join('')
            : '<div class="empty">No learner requests right now.</div>';

        document.querySelectorAll('[data-accept]').forEach(button => {
            button.onclick = () => respond(button.dataset.accept, 'accept');
        });

        document.querySelectorAll('[data-reject]').forEach(button => {
            button.onclick = () => respond(button.dataset.reject, 'reject');
        });
    } catch (error) {
        $('mentorRequests').textContent = error.message;
    }
}

async function respond(id, action) {
    try {
        const data = await api(`/sessions/${id}/respond`, {
            method: 'PATCH',
            body: JSON.stringify({ action })
        });

        toast(data.message || 'Request updated.');

        await Promise.all([
            loadMentorRequests(),
            renderMentorSlots(),
            loadSessions(),
            loadWallet(),
            loadNotifications()
        ]);
    } catch (error) {
        toast(error.message);
    }
}

// SESSIONS
async function loadSessions() {
    try {
        const data = await api('/sessions');
        const sessions = data.sessions || [];

        const renderSession = session => {
            const isLearner =
                String(session.learner?._id) === String(currentUser._id);

            const otherPerson = isLearner
                ? session.mentor?.name
                : session.learner?.name;

            const isCompleted = session.status === 'completed';

            return `
                <div class="session-row">
                    <div class="row-info">
                        <b>${esc(session.subtopic)} · ${esc(session.topic)}</b>
                        <small>
                            ${isLearner ? 'Mentor' : 'Learner'}:
                            ${esc(otherPerson || '')}
                            · ${dateFmt(session.scheduledAt)}
                        </small>
                    </div>

                    <span class="pill orange">${esc(session.status)}</span>

                    ${activeRole === 'learner' && isLearner &&
                        session.status === 'accepted' ? `
                        <button class="btn primary small" data-complete="${session._id}">
                            Complete session
                        </button>
                    ` : ''}

                    ${isCompleted && !session.feedbackSubmitted ? `
                        <button class="btn small outline" data-feedback="${session._id}">
                            Feedback
                        </button>
                    ` : ''}

                    ${activeRole === 'learner' && isLearner &&
                        session.status === 'accepted' ? `
                        <button class="btn small outline" data-reschedule="${session._id}">
                            Change time
                        </button>
                    ` : ''}

                    ${['pending', 'accepted', 'reschedule_requested'].includes(session.status) ? `
                        <button class="btn small danger" data-cancel="${session._id}">
                            Cancel
                        </button>
                    ` : ''}

                    <small>${session.credits} cr</small>
                </div>
            `;
        };

        $('sessionList').innerHTML = sessions.length
            ? sessions.map(renderSession).join('')
            : '<div class="empty">You have no sessions yet.</div>';

        $('homeSessions').innerHTML =
            sessions.slice(0, 3).map(renderSession).join('') ||
            '<div class="empty">No sessions yet.</div>';

        document.querySelectorAll('[data-complete]').forEach(button => {
            button.onclick = async () => {
                if (!confirm('Have you completed this learning session?')) return;

                try {
                    const result = await api(
                        `/sessions/${button.dataset.complete}/complete`,
                        { method: 'PATCH' }
                    );

                    toast(result.message || 'Session completed.');

                    await Promise.all([
                        loadSessions(),
                        loadWallet(),
                        loadStats(),
                        loadNotifications()
                    ]);
                } catch (error) {
                    toast(error.message);
                }
            };
        });

        document.querySelectorAll('[data-cancel]').forEach(button => {
            button.onclick = async () => {
                if (!confirm('Cancel this session?')) return;

                try {
                    const result = await api(
                        `/sessions/${button.dataset.cancel}/cancel`,
                        { method: 'PATCH' }
                    );

                    toast(result.message || 'Session cancelled.');

                    await Promise.all([
                        loadSessions(),
                        loadWallet(),
                        loadNotifications()
                    ]);
                } catch (error) {
                    toast(error.message);
                }
            };
        });

        document.querySelectorAll('[data-feedback]').forEach(button => {
            button.onclick = async () => {
                const rating = Number(prompt('Rate this session from 1 to 5'));

                if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
                    return toast('Please enter a rating from 1 to 5.');
                }

                const comment = prompt('Share your feedback (optional)') || '';

                try {
                    await api(`/sessions/${button.dataset.feedback}/feedback`, {
                        method: 'POST',
                        body: JSON.stringify({ rating, comment })
                    });

                    toast('Feedback submitted.');
                    await loadSessions();
                } catch (error) {
                    toast(error.message);
                }
            };
        });

        document.querySelectorAll('[data-reschedule]').forEach(button => {
            button.onclick = () => {
                const field = $('rescheduleDateTime');

                field.min = localDateTime(new Date());
                field.value = '';

                $('rescheduleSessionId').value = button.dataset.reschedule;
                $('rescheduleModal').classList.add('open');

                if (field.showPicker) field.showPicker();
            };
        });
    } catch (error) {
        $('sessionList').textContent = error.message;
    }
}

// RESCHEDULE REQUEST
$('rescheduleForm').onsubmit = async event => {
    event.preventDefault();

    const value = $('rescheduleDateTime').value;
    if (!value) return toast('Choose a new date and time.');

    try {
        const sessionId = $('rescheduleSessionId').value;

        const data = await api(`/sessions/${sessionId}/reschedule`, {
            method: 'PATCH',
            body: JSON.stringify({
                scheduledAt: new Date(value).toISOString()
            })
        });

        $('rescheduleModal').classList.remove('open');

        toast(data.message || 'Reschedule request sent for mentor approval.');

        await Promise.all([
            loadSessions(),
            loadNotifications()
        ]);
    } catch (error) {
        toast(error.message);
    }
};

// WALLET
async function loadWallet() {
    try {
        const data = await api('/wallet');

        // Supports both the old and updated wallet response formats.
        const wallet = data.wallet || data;
        const credits = wallet.credits ?? currentUser.credits ?? 0;
        const transactions = data.transactions || [];

        $('walletEmail').textContent = wallet.email || currentUser.email;
        $('walletCredits').textContent = credits + ' credits';
        $('sideCredits').textContent = credits;
        $('homeCredits').textContent = credits + ' cr';
        $('profileCredits').textContent = credits + ' cr';

        $('transactions').innerHTML = transactions.map(transaction => {
            const positive = ['earned', 'refunded'].includes(transaction.kind);

            return `
                <div class="transaction-row">
                    <div class="row-info">
                        <b>${esc(transaction.description)}</b>
                        <small>${dateFmt(transaction.createdAt)}</small>
                    </div>

                    <span class="amount">
                        ${positive ? '+' : '−'}${transaction.amount} cr
                    </span>
                </div>
            `;
        }).join('') || '<div class="empty">No transactions yet.</div>';

        currentUser.credits = credits;
    } catch (error) {
        console.error('Wallet:', error.message);
    }
}

// PROFILE
$('profileForm').onsubmit = async event => {
    event.preventDefault();

    try {
        const payload = {
            activeRole,
            name: $('profileName').value.trim(),
            course: $('profileCourse').value.trim(),
            year: $('profileYear').value,
            bio: $('profileBio').value,
            availability: $('profileAvailability').value
        };

        if (activeRole === 'mentor') {
            payload.teachSkills = splitSkills($('profileTeach').value);
        } else {
            payload.learnSkills = splitSkills($('profileLearn').value);
        }

        const data = await api('/users/me', {
            method: 'PATCH',
            body: JSON.stringify(payload)
        });

        currentUser = data.user;

        userUI();
        toast('Profile updated successfully.');
        await loadStats();
    } catch (error) {
        toast(error.message);
    }
};

// PROJECT TEAMS
async function loadProjects() {
    try {
        const data = await api('/projects');
        const projects = data.projects || [];

        $('projectGrid').innerHTML = projects.map(project => {
            const members = project.members || [];

            const joined = members.some(member =>
                String(member._id) === String(currentUser._id)
            );

            const owner =
                String(project.owner?._id) === String(currentUser._id);

            return `
                <article class="team-card">
                    <span class="pill">${esc(project.category || 'Project')}</span>
                    <h3>${esc(project.title)}</h3>
                    <p>${esc(project.description)}</p>

                    <div class="tags">
                        ${(project.skills || []).map(skill =>
                            `<span class="tag">${esc(skill)}</span>`
                        ).join('')}
                    </div>

                    <div class="team-bottom">
                        <span>${members.length}/${project.capacity} members</span>

                        ${owner ? `
                            <button class="text-btn" data-edit-project="${project._id}">
                                Edit
                            </button>
                            <button class="text-btn" data-delete-project="${project._id}">
                                Delete
                            </button>
                        ` : joined ? `
                            <button class="text-btn" data-leave-project="${project._id}">
                                Leave
                            </button>
                        ` : `
                            <button class="text-btn" data-join="${project._id}">
                                Join
                            </button>
                        `}
                    </div>
                </article>
            `;
        }).join('') || '<div class="empty">No projects yet.</div>';

        document.querySelectorAll('[data-join]').forEach(button => {
            button.onclick = async () => {
                try {
                    const result = await api(
                        `/projects/${button.dataset.join}/join`,
                        { method: 'POST' }
                    );

                    toast(result.message || 'You joined the project.');
                    await loadProjects();
                } catch (error) {
                    toast(error.message);
                }
            };
        });

        document.querySelectorAll('[data-leave-project]').forEach(button => {
            button.onclick = async () => {
                try {
                    await api(
                        `/projects/${button.dataset.leaveProject}/members/me`,
                        { method: 'DELETE' }
                    );

                    toast('You left the project.');
                    await loadProjects();
                } catch (error) {
                    toast(error.message);
                }
            };
        });

        document.querySelectorAll('[data-delete-project]').forEach(button => {
            button.onclick = async () => {
                if (!confirm('Delete this project?')) return;

                try {
                    await api('/projects/' + button.dataset.deleteProject, {
                        method: 'DELETE'
                    });

                    toast('Project deleted.');
                    await loadProjects();
                } catch (error) {
                    toast(error.message);
                }
            };
        });

        document.querySelectorAll('[data-edit-project]').forEach(button => {
            button.onclick = async () => {
                const title = prompt('Project title');
                if (title === null) return;

                const description = prompt('Project description');
                if (description === null) return;

                const skills = prompt('Skills needed, separated by commas');
                if (skills === null) return;

                const capacity = Number(prompt('Team capacity (2–20)', '4'));

                if (!Number.isInteger(capacity) || capacity < 2 || capacity > 20) {
                    return toast('Enter a team capacity between 2 and 20.');
                }

                try {
                    await api('/projects/' + button.dataset.editProject, {
                        method: 'PATCH',
                        body: JSON.stringify({
                            title,
                            description,
                            skills: splitSkills(skills),
                            capacity
                        })
                    });

                    toast('Project updated.');
                    await loadProjects();
                } catch (error) {
                    toast(error.message);
                }
            };
        });
    } catch (error) {
        $('projectGrid').textContent = error.message;
    }
}

$('openProject').onclick = () => {
    $('projectModal').classList.add('open');
};

$('projectForm').onsubmit = async event => {
    event.preventDefault();

    try {
        const result = await api('/projects', {
            method: 'POST',
            body: JSON.stringify({
                title: $('projectTitle').value.trim(),
                description: $('projectDescription').value.trim(),
                skills: splitSkills($('projectSkills').value),
                capacity: Number($('projectCapacity').value)
            })
        });

        $('projectModal').classList.remove('open');
        event.target.reset();

        toast(result.message || 'Project published.');
        await loadProjects();
    } catch (error) {
        toast(error.message);
    }
};

// NOTIFICATIONS
async function loadNotifications() {
    try {
        const data = await api('/notifications');

        notificationCache = data.notifications || [];

        const unread = notificationCache.filter(item => !item.read);

        $('notificationCount').textContent =
            unread.length ? `(${unread.length})` : '';
    } catch (error) {
        console.error('Notifications:', error.message);
    }
}

$('notificationBtn').onclick = async () => {
    await loadNotifications();

    const items = notificationCache;

    if (!items.length) {
        alert('No notifications yet.');
        return;
    }

    alert(items.map(item =>
        `${item.read ? '' : '● '}${item.message}`
    ).join('\n\n'));

    for (const item of items.filter(notification => !notification.read)) {
        try {
            await api(`/notifications/${item._id}/read`, {
                method: 'PATCH'
            });
        } catch (error) {
            console.error(error.message);
        }
    }

    await loadNotifications();
};

// CLOSE MODALS
document.querySelectorAll('[data-close]').forEach(button => {
    button.onclick = () => {
        $(button.dataset.close).classList.remove('open');
    };
});

document.querySelectorAll('.modal-backdrop').forEach(modal => {
    modal.addEventListener('click', event => {
        if (event.target === modal) {
            modal.classList.remove('open');
        }
    });
});

// AUTO LOGIN
(async function initialiseApp() {
    if (!token) return;

    try {
        const data = await api('/auth/me');

        currentUser = data.user;

        activeRole = localStorage.getItem('skillswap_active_role') || 'learner';

        if (!hasRole(activeRole)) {
            activeRole = hasRole('learner') ? 'learner' : 'mentor';
        }

        localStorage.setItem('skillswap_active_role', activeRole);

        await startApp();
    } catch (error) {
        logout();
        toast('Please sign in again.');
    }
})();
