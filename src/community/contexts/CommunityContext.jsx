import { createContext, useContext, useState, useEffect } from 'react';

const CommunityContext = createContext(null);

// LocalStorage keys (v2: clean slate without legacy sample/dummy records)
const STORAGE_KEYS = {
    ANNOUNCEMENTS: 'griya_announcements_v2',
    TAKJIL_SCHEDULE: 'griya_takjil_schedule_v2',
    KERJA_BAKTI: 'griya_kerja_bakti_v2',
    ARISAN: 'griya_arisan_v2',
    PEDULI: 'griya_peduli_v2'
};

// Honest empty defaults (no fabricated resident names, fake blocks C/D, or fake medical cases)
const DEFAULT_ANNOUNCEMENTS = [];

const DEFAULT_TAKJIL = {
    year: 2026,
    schedule: []
};

const DEFAULT_KERJA_BAKTI = [];

const DEFAULT_ARISAN = {
    name: 'Arisan Warga Griya Sakinah',
    amount: 100000,
    period: 'monthly',
    nextDraw: '',
    members: [],
    history: []
};

const DEFAULT_PEDULI = {
    cases: [],
    totalDonations: 0,
    totalCases: 0,
    completedCases: 0
};

// Helper functions
const getData = (key, defaultValue) => {
    const data = localStorage.getItem(key);
    if (!data) {
        localStorage.setItem(key, JSON.stringify(defaultValue));
        return defaultValue;
    }
    return JSON.parse(data);
};

const setData = (key, value) => {
    localStorage.setItem(key, JSON.stringify(value));
};

export const useCommunity = () => {
    const context = useContext(CommunityContext);
    if (!context) {
        throw new Error('useCommunity must be used within CommunityProvider');
    }
    return context;
};

export const CommunityProvider = ({ children }) => {
    const [announcements, setAnnouncements] = useState([]);
    const [takjilSchedule, setTakjilSchedule] = useState({ year: 2026, schedule: [] });
    const [kerjaBakti, setKerjaBakti] = useState([]);
    const [arisan, setArisan] = useState({ members: [], history: [] });
    const [peduli, setPeduli] = useState({ cases: [], totalDonations: 0 });

    useEffect(() => {
        setAnnouncements(getData(STORAGE_KEYS.ANNOUNCEMENTS, DEFAULT_ANNOUNCEMENTS));
        setTakjilSchedule(getData(STORAGE_KEYS.TAKJIL_SCHEDULE, DEFAULT_TAKJIL));
        setKerjaBakti(getData(STORAGE_KEYS.KERJA_BAKTI, DEFAULT_KERJA_BAKTI));
        setArisan(getData(STORAGE_KEYS.ARISAN, DEFAULT_ARISAN));
        setPeduli(getData(STORAGE_KEYS.PEDULI, DEFAULT_PEDULI));
    }, []);

    // Announcement CRUD
    const addAnnouncement = (data) => {
        const newAnn = {
            id: `ann-${Date.now()}`,
            ...data,
            createdAt: new Date().toISOString()
        };
        const updated = [newAnn, ...announcements];
        setData(STORAGE_KEYS.ANNOUNCEMENTS, updated);
        setAnnouncements(updated);
        return newAnn;
    };

    const updateAnnouncement = (id, data) => {
        const updated = announcements.map(a => a.id === id ? { ...a, ...data } : a);
        setData(STORAGE_KEYS.ANNOUNCEMENTS, updated);
        setAnnouncements(updated);
    };

    const deleteAnnouncement = (id) => {
        const updated = announcements.filter(a => a.id !== id);
        setData(STORAGE_KEYS.ANNOUNCEMENTS, updated);
        setAnnouncements(updated);
    };

    // Takjil Schedule CRUD
    const updateTakjilSchedule = (schedule) => {
        const updated = { ...takjilSchedule, schedule };
        setData(STORAGE_KEYS.TAKJIL_SCHEDULE, updated);
        setTakjilSchedule(updated);
    };

    const addTakjilDonatur = (date, donatur, menu) => {
        const updated = takjilSchedule.schedule.map(item =>
            item.date === date
                ? { ...item, donatur, menu, status: 'confirmed' }
                : item
        );
        updateTakjilSchedule(updated);
    };

    // Kerja Bakti CRUD
    const addKerjaBakti = (data) => {
        const newKb = {
            id: `kb-${Date.now()}`,
            ...data,
            status: 'upcoming',
            participants: []
        };
        const updated = [...kerjaBakti, newKb];
        setData(STORAGE_KEYS.KERJA_BAKTI, updated);
        setKerjaBakti(updated);
        return newKb;
    };

    const updateKerjaBakti = (id, data) => {
        const updated = kerjaBakti.map(kb => kb.id === id ? { ...kb, ...data } : kb);
        setData(STORAGE_KEYS.KERJA_BAKTI, updated);
        setKerjaBakti(updated);
    };

    const joinKerjaBakti = (id, participant) => {
        const updated = kerjaBakti.map(kb => {
            if (kb.id === id && !kb.participants.includes(participant)) {
                return { ...kb, participants: [...kb.participants, participant] };
            }
            return kb;
        });
        setData(STORAGE_KEYS.KERJA_BAKTI, updated);
        setKerjaBakti(updated);
    };

    // Arisan functions
    const spinArisan = () => {
        const eligibleMembers = arisan.members.filter(m => m.status === 'active' && !m.hasWon);
        if (eligibleMembers.length === 0) return null;

        const winner = eligibleMembers[Math.floor(Math.random() * eligibleMembers.length)];
        const today = new Date().toISOString().split('T')[0];

        const updatedMembers = arisan.members.map(m =>
            m.id === winner.id ? { ...m, hasWon: true, wonDate: today } : m
        );
        const updatedHistory = [
            { date: today, winner: winner.name, blok: winner.blok, amount: arisan.amount * arisan.members.length },
            ...arisan.history
        ];

        const updated = { ...arisan, members: updatedMembers, history: updatedHistory };
        setData(STORAGE_KEYS.ARISAN, updated);
        setArisan(updated);

        return winner;
    };

    const addArisanMember = (member) => {
        const newMember = {
            id: `m${Date.now()}`,
            ...member,
            status: 'active',
            hasWon: false,
            payments: [],
            joinedAt: new Date().toISOString()
        };
        const updated = { ...arisan, members: [...arisan.members, newMember] };
        setData(STORAGE_KEYS.ARISAN, updated);
        setArisan(updated);
        return newMember;
    };

    const updateArisanMember = (id, data) => {
        const updatedMembers = arisan.members.map(m =>
            m.id === id ? { ...m, ...data } : m
        );
        const updated = { ...arisan, members: updatedMembers };
        setData(STORAGE_KEYS.ARISAN, updated);
        setArisan(updated);
    };

    const removeArisanMember = (id) => {
        const updatedMembers = arisan.members.filter(m => m.id !== id);
        const updated = { ...arisan, members: updatedMembers };
        setData(STORAGE_KEYS.ARISAN, updated);
        setArisan(updated);
    };

    const recordArisanPayment = (memberId, period, amount) => {
        const payment = {
            id: `pay${Date.now()}`,
            period,
            amount,
            paidAt: new Date().toISOString()
        };
        const updatedMembers = arisan.members.map(m => {
            if (m.id === memberId) {
                const payments = m.payments || [];
                return { ...m, payments: [...payments, payment] };
            }
            return m;
        });
        const updated = { ...arisan, members: updatedMembers };
        setData(STORAGE_KEYS.ARISAN, updated);
        setArisan(updated);
        return payment;
    };

    const updateArisanSettings = (settings) => {
        const updated = { ...arisan, ...settings };
        setData(STORAGE_KEYS.ARISAN, updated);
        setArisan(updated);
    };

    const resetArisan = () => {
        const resetMembers = arisan.members.map(m => ({ ...m, hasWon: false, wonDate: null }));
        const updated = { ...arisan, members: resetMembers, history: [] };
        setData(STORAGE_KEYS.ARISAN, updated);
        setArisan(updated);
    };

    // Peduli (Solidarity Fund) functions
    const addPeduliCase = (data) => {
        const newCase = {
            id: `case-${Date.now()}`,
            ...data,
            collectedAmount: 0,
            status: 'active',
            createdAt: new Date().toISOString(),
            donations: []
        };
        const updated = {
            ...peduli,
            cases: [newCase, ...peduli.cases],
            totalCases: peduli.totalCases + 1
        };
        setData(STORAGE_KEYS.PEDULI, updated);
        setPeduli(updated);
        return newCase;
    };

    const donateToPeduli = (caseId, donation) => {
        const newDonation = {
            id: `d${Date.now()}`,
            ...donation,
            date: new Date().toISOString().split('T')[0]
        };

        const updatedCases = peduli.cases.map(c => {
            if (c.id === caseId) {
                const newCollected = c.collectedAmount + donation.amount;
                return {
                    ...c,
                    collectedAmount: newCollected,
                    donations: [...c.donations, newDonation],
                    status: newCollected >= c.targetAmount ? 'completed' : 'active'
                };
            }
            return c;
        });

        const completedCount = updatedCases.filter(c => c.status === 'completed').length;
        const updated = {
            ...peduli,
            cases: updatedCases,
            totalDonations: peduli.totalDonations + donation.amount,
            completedCases: completedCount
        };
        setData(STORAGE_KEYS.PEDULI, updated);
        setPeduli(updated);
    };

    const closePeduliCase = (caseId) => {
        const updated = {
            ...peduli,
            cases: peduli.cases.map(c =>
                c.id === caseId ? { ...c, status: 'closed' } : c
            )
        };
        setData(STORAGE_KEYS.PEDULI, updated);
        setPeduli(updated);
    };

    const value = {
        // Announcements
        announcements,
        addAnnouncement,
        updateAnnouncement,
        deleteAnnouncement,

        // Takjil
        takjilSchedule,
        updateTakjilSchedule,
        addTakjilDonatur,

        // Kerja Bakti
        kerjaBakti,
        addKerjaBakti,
        updateKerjaBakti,
        joinKerjaBakti,

        // Arisan
        arisan,
        spinArisan,
        addArisanMember,
        updateArisanMember,
        removeArisanMember,
        recordArisanPayment,
        updateArisanSettings,
        resetArisan,

        // Peduli
        peduli,
        addPeduliCase,
        donateToPeduli,
        closePeduliCase
    };

    return (
        <CommunityContext.Provider value={value}>
            {children}
        </CommunityContext.Provider>
    );
};

export default CommunityContext;
