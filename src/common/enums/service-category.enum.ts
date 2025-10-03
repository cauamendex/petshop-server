export enum ServiceCategory {
    BANHO = 'BANHO',
    TOSA = 'TOSA',
    BANHO_TOSA = 'BANHO_TOSA',
    CONSULTAS = 'CONSULTA',
    EXAMES = 'EXAME',
    VACINAÇÃO = 'VACINA',
    CIRURGIA = 'CIRURGIA',
    HOTELARIA = 'HOTEL',
    PASSEIO = 'PASSEIO',
    TAXI_PET = 'TAXI_PET',
    ADESTRAMENTO = 'ADESTRAMENTO',
    CRECHE = 'CRECHE',
    OUTROS = 'OUTROS'
}

export const SERVICE_CATEGORY_LABELS = {
    [ServiceCategory.BANHO]: 'Banho',
    [ServiceCategory.TOSA]: 'Tosa',
    [ServiceCategory.BANHO_TOSA]: 'Banho e Tosa',
    [ServiceCategory.CONSULTAS]: 'Consultas',
    [ServiceCategory.EXAMES]: 'Exames',
    [ServiceCategory.VACINAÇÃO]: 'Vacinação',
    [ServiceCategory.CIRURGIA]: 'Cirurgia',
    [ServiceCategory.HOTELARIA]: 'Hotelaria',
    [ServiceCategory.PASSEIO]: 'Passeio',
    [ServiceCategory.TAXI_PET]: 'Taxi Pet',
    [ServiceCategory.ADESTRAMENTO]: 'Adestramento',
    [ServiceCategory.CRECHE]: 'Creche',
    [ServiceCategory.OUTROS]: 'Outros',
}; 