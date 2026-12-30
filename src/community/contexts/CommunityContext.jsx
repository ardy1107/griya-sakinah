import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
    DEFAULT_ARISAN,
    DEFAULT_PEDULI,
    loadCommunityData,
    createAnnouncementRecord,
    updateAnnouncementRecord,
    deleteAnnouncementRecord,
    createKerjaBaktiRecord,
    updateKerjaBaktiRecord,
    deleteKerjaBaktiRecord,
    rsvpKerjaBaktiRecord,
    addArisanMemberRecord,
    updateArisanMemberRecord,
    removeArisanMemberRecord,
    recordArisanPaymentRecord,
    updateArisanSettingsRecord,
    recordArisanWinnerRecord,
    resetArisanCycleRecord,
    createPeduliCaseRecord,
    updatePeduliCaseStatusRecord,
    createPeduliDonationRecord,
    updatePeduliDonationStatusRecord
} from '../../services/communityService';

const CommunityContext = createContext(null);

export const useCommunity = () => {
    const context = useContext(CommunityContext);
    if (!context) {
        throw new Error('useCommunity must be used within CommunityProvider');
    }
    return context;
};

export const CommunityProvider = ({ children }) => {
    const [announcements, setAnnouncements] = useState([]);
    const [kerjaBakti, setKerjaBakti] = useState([]);
    const [arisan, setArisan] = useState(DEFAULT_ARISAN);
    const [peduli, setPeduli] = useState(DEFAULT_PEDULI);
    const [dataSource, setDataSource] = useState('loading');
    const [loading, setLoading] = useState(true);

    const refresh = useCallback(async ({ forceRecheck = false } = {}) => {
        setLoading(true);
        try {
            const result = await loadCommunityData({ forceRecheck });
            setAnnouncements(result.announcements || []);
            setKerjaBakti(result.kerjaBakti || []);
            setArisan(result.arisan || DEFAULT_ARISAN);
            setPeduli(result.peduli || DEFAULT_PEDULI);
            setDataSource(result.source);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh]);

    // Announcement CRUD
    const addAnnouncement = async (data) => {
        const { item } = await createAnnouncementRecord(data, announcements);
        await refresh();
        return item;
    };

    const updateAnnouncement = async (id, data) => {
        await updateAnnouncementRecord(id, data, announcements);
        await refresh();
    };

    const deleteAnnouncement = async (id) => {
        await deleteAnnouncementRecord(id, announcements);
        await refresh();
    };

    // Kerja Bakti CRUD & RSVP
    const addKerjaBakti = async (data) => {
        const { item } = await createKerjaBaktiRecord(data, kerjaBakti);
        await refresh();
        return item;
    };

    const updateKerjaBakti = async (id, data) => {
        await updateKerjaBaktiRecord(id, data, kerjaBakti);
        await refresh();
    };

    const deleteKerjaBakti = async (id) => {
        await deleteKerjaBaktiRecord(id, kerjaBakti);
        await refresh();
    };

    const joinKerjaBakti = async (id, participant) => {
        const payload = typeof participant === 'string'
            ? { nama: participant, blok: '-' }
            : participant;
        const { participant: created } = await rsvpKerjaBaktiRecord(id, payload, kerjaBakti);
        await refresh();
        return created;
    };

    // Arisan functions
    const getEligibleArisanMembers = useCallback(() => {
        return (arisan.members || []).filter((m) => m.status !== 'inactive' && !m.hasWon);
    }, [arisan.members]);

    const spinArisan = async (preselectedWinnerId = null) => {
        const eligibleMembers = getEligibleArisanMembers();
        if (eligibleMembers.length === 0) return null;

        const winner = preselectedWinnerId
            ? eligibleMembers.find((m) => m.id === preselectedWinnerId) || eligibleMembers[0]
            : eligibleMembers[Math.floor(Math.random() * eligibleMembers.length)];

        const { winner: savedWinner } = await recordArisanWinnerRecord(winner, arisan);
        await refresh();
        return savedWinner;
    };

    const addArisanMember = async (member) => {
        const { member: created } = await addArisanMemberRecord(member, arisan);
        await refresh();
        return created;
    };

    const updateArisanMember = async (id, data) => {
        await updateArisanMemberRecord(id, data, arisan);
        await refresh();
    };

    const removeArisanMember = async (id) => {
        await removeArisanMemberRecord(id, arisan);
        await refresh();
    };

    const recordArisanPayment = async (memberId, period, amount) => {
        const { payment } = await recordArisanPaymentRecord(memberId, period, amount, arisan);
        await refresh();
        return payment;
    };

    const updateArisanSettings = async (settings) => {
        await updateArisanSettingsRecord(settings, arisan);
        await refresh();
    };

    const resetArisan = async () => {
        await resetArisanCycleRecord(arisan);
        await refresh();
    };

    // Peduli (Solidarity Fund) functions
    const addPeduliCase = async (data, options = { asAdmin: false }) => {
        const { item } = await createPeduliCaseRecord(data, peduli.cases || [], options);
        await refresh();
        return item;
    };

    const donateToPeduli = async (caseId, donation, options = { asAdmin: false }) => {
        const { donation: created } = await createPeduliDonationRecord(caseId, donation, peduli.cases || [], options);
        await refresh();
        return created;
    };

    const closePeduliCase = async (caseId) => {
        await updatePeduliCaseStatusRecord(caseId, 'closed', peduli.cases || []);
        await refresh();
    };

    const updatePeduliCaseStatus = async (caseId, status) => {
        await updatePeduliCaseStatusRecord(caseId, status, peduli.cases || []);
        await refresh();
    };

    const updatePeduliDonationStatus = async (caseId, donationId, status) => {
        await updatePeduliDonationStatusRecord(caseId, donationId, status, peduli.cases || []);
        await refresh();
    };

    const value = {
        loading,
        dataSource,
        refresh,

        // Announcements
        announcements,
        addAnnouncement,
        updateAnnouncement,
        deleteAnnouncement,

        // Kerja Bakti
        kerjaBakti,
        addKerjaBakti,
        updateKerjaBakti,
        deleteKerjaBakti,
        joinKerjaBakti,

        // Arisan
        arisan,
        getEligibleArisanMembers,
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
        closePeduliCase,
        updatePeduliCaseStatus,
        updatePeduliDonationStatus
    };

    return (
        <CommunityContext.Provider value={value}>
            {children}
        </CommunityContext.Provider>
    );
};

export default CommunityContext;
