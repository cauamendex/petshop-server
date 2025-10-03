import { registerDecorator, ValidationOptions, ValidationArguments } from 'class-validator';
import { cpf, cnpj } from 'cpf-cnpj-validator';

export function IsCpfOrCnpjByType(validationOptions?: ValidationOptions) {
  return function (object: Object, propertyName: string) {
    registerDecorator({
      name: 'isCpfOrCnpjByType',
      target: object.constructor,
      propertyName: propertyName,
      options: validationOptions,
      validator: {
        validate(value: any, args: ValidationArguments) {
          const obj = args.object as any;
          if (obj.document_type === 'cpf') {
            return cpf.isValid(value);
          } else if (obj.document_type === 'cnpj') {
            return cnpj.isValid(value);
          }
          return false;
        },
        defaultMessage(args: ValidationArguments) {
          return `O campo ${args.property} deve ser um CPF ou CNPJ válido conforme o tipo informado.`;
        },
      },
    });
  };
}
