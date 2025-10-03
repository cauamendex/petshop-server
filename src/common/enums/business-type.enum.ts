export enum BusinessType {
  PETSHOP = 'PETSHOP',
  VETERINARIA = 'VETERINARIA',
  HOTEL = 'HOTEL',
  CRECHE = 'CRECHE',
  TAXI_PET = 'TAXI_PET',
  ADESTRAMENTO = 'ADESTRAMENTO',
  TOSA_BANHO = 'TOSA_BANHO',
  OUTROS = 'OUTROS'
}

export const BUSINESS_TYPE_LABELS = {
  [BusinessType.PETSHOP]: 'Pet Shop',
  [BusinessType.VETERINARIA]: 'Veterinária',
  [BusinessType.HOTEL]: 'Hotel Pet',
  [BusinessType.CRECHE]: 'Creche Pet',
  [BusinessType.TAXI_PET]: 'Taxi Pet',
  [BusinessType.ADESTRAMENTO]: 'Adestramento',
  [BusinessType.TOSA_BANHO]: 'Tosa e Banho',
  [BusinessType.OUTROS]: 'Outros'
}; 