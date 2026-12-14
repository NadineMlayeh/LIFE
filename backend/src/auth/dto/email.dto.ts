import { IsEmail, IsString, Length } from 'class-validator';

export class EmailDto {
  @IsEmail()
  email!: string;
}

export class ResendDto {
  // Existing clients send the login identifier under the historical email key.
  @IsString()
  @Length(1, 320)
  email!: string;
}
