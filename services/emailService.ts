import nodemailer from "nodemailer";
import dayjs from "dayjs";
import "dotenv/config";
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";

const emailHost = process.env.email_host;
const emailPort = process.env.email_port;
const emailAddress = process.env.email_address;
const emailAddressPassword = process.env.email_address_password;
const host = process.env.site_link;
const secret_key = process.env.secret_key;

const emailsTransporter = nodemailer.createTransport({
    host: emailHost as string,
    port: Number(emailPort),
    secure: true,
    auth: {
        user: emailAddress as string,
        pass: emailAddressPassword as string,
    },
} as any);

function sendAutomaticEmail(mailOptions: nodemailer.SendMailOptions) {
    return new Promise<nodemailer.SentMessageInfo>((resolve, reject) => {
        emailsTransporter.sendMail(mailOptions, (error, info) => {
            if (error) {
                reject(error);
            } else {
                resolve(info);
            }
        });
    });
}

function generateEmailTemplate(username: string, mainContent: string, footerContent: string, unsubscribeButton: string | boolean = false) {
    return `
       <div style="text-align: center; background-color: #e6e6e6; border-radius: 34px; padding: 10px;">
  <!-- Logo -->
  <a href="https://${host}" target="_blank">Excerptum</a>

  <!-- Inner Content -->
  <div style="background-color: #ffffff; border-radius: 34px; text-align: center; padding: 4px 28px;">
    <p style="font-size: 20px; font-weight: normal; margin-bottom: 20px;  color: #121314;">Greetings, ${username}</p>
    <div style="margin-top: 20px; font-size: 18px; line-height: 1.6; margin-bottom: 20px;  color: #121314;">${mainContent}</div>
    <p style="font-size: 18px; line-height: 1.6; margin-bottom: 20px;  color: #121314;">${footerContent} <br>Exceptum</p>
    <p style="font-size: 14px; font-style: italic; margin-top: 20px;  color: #121314;">This e-mail was sent automatically. Please do not reply to it.</p>
  </div>

  ${unsubscribeButton ? unsubscribeButton : ""}
</div>
  `;
}

function generateEmailButton(link: string, text: string) {
    return `
    <div>
      <a href="${link}" style="
        display: inline-block;
        background-color: #653434;
        color: #fbefdf;
        padding: 12px 30px;
        text-decoration: none;
        font-size: 16px;
        border-radius: 20px;
        margin-top: 26px;
        cursor: pointer;
      ">
        ${text.toUpperCase()}
      </a>
    </div>
  `;
}

// GENERAL

function sendResetPasswordEmail(email: string, username: string, resetToken: string, userRole: string) {
    const buttonUrl = `${host}/password-reset/accept?token=${resetToken}`;
    const mainContent = `Am primit o cerere de resetare a parolei contului tău. Dacă ai fost tu, poți să apeși butonul de mai jos pentru a alege o parolă nouă. Ai grijă: linkul este valid 10 minute!
        ${generateEmailButton(buttonUrl, "Resetează Parola")}
        <p>Dacă nu ai făcut tu această cerere, nu te îngrijora, totul e în regulă cu contul tău! 🙂</p>
        `;
    const footerContent = "Mulțumim că faci parte din comunitatea noastră, ";
    const mailOptions = {
        from: emailAddress,
        to: email,
        subject: "Resetare parolă cont",
        html: generateEmailTemplate(username, mainContent, footerContent)
    };

    return sendAutomaticEmail(mailOptions);
}

function verificationLinkEmail(email: string, username: string, token: string, userId: string) {
    const buttonUrl = `${host}/account/activate?token=${token}&identifier=${userId}`;
    const mainContent = `
       We're delighted you joined our Excerptum community! Just one more step to activate your account.
       <p>Click on the button below. The link is valid for 48 hours.</p>
        ${generateEmailButton(buttonUrl, "Activate account")}
        <br>
         <p>If you have issues, please access the link below: </p>
         <br>
        <a href=${buttonUrl} 
        style="
          display: inline-block;
          text-decoration: none;
          font-size: 16px;
          border-radius: 8px;
          margin-bottom: 20px;
          cursor: pointer;
        ">
        ${`${host}/account/activate...`}
          </a>
        `;
    const footerContent = "Thank you for your trust, ";
    const mailOptions = {
        from: emailAddress,
        to: email,
        subject: "Welcome! Activate your account on Excerptum",
        html: generateEmailTemplate(username, mainContent, footerContent)
    };
    return sendAutomaticEmail(mailOptions);
}

function activateAccountReminderEmail(email: string, username: string, token: string, userId: string) {
    const buttonUrl = `${host}/account/activate?token=${token}&identifier=${userId}`;
    const mainContent = `
Mai ai doar o zi pentru a-ți activa contul pe MăDezvolt!
<p>Activarea contului îți va deschide accesul la oportunități, cursuri și resurse personalizate, gândite special pentru tine.</p>
<p>Te invităm să faci acest pas simplu și rapid – durează doar câteva minute și te ajută să profiți la maxim de toate avantajele noastre.</p>
${generateEmailButton(buttonUrl, "Activează contul acum")}`;
    const footerContent = "Cu cele mai bune gânduri,";
    const mailOptions = {
        from: emailAddress,
        to: email,
        subject: 'Mai ai o zi să îți activezi contul',
        html: generateEmailTemplate(username, mainContent, footerContent)
    };
    return sendAutomaticEmail(mailOptions);
}

function accountDeletedDueToInactivationEmail(email: string, username: string) {
    const buttonUrl = `${host}/register`;
    const mainContent = `
Observăm că nu ți-ai activat contul pe MăDezvolt în perioada stabilită, așa că, din păcate, am fost nevoiți să-l ștergem.</p>
<p>Dacă dorești să beneficiezi în continuare de oportunități gratuite și resurse personalizate, va trebui să îți creezi un cont nou.</p>
<p>Ne-ar face plăcere să te avem din nou în comunitatea noastră!
${generateEmailButton(buttonUrl, "Înregistrează-te din nou")}`;
    const footerContent = "Cu cele mai bune gânduri,";
    const mailOptions = {
        from: emailAddress,
        to: email,
        subject: 'Contul măDezvolt neactivat a fost șters automat',
        html: generateEmailTemplate(username, mainContent, footerContent)
    };
    return sendAutomaticEmail(mailOptions);
}

function sendInvitationEmail(companyName: string, email: string, role: string, token: string, userId: string, projectTitle?: string) {
    const buttonUrl = `${host}/invitation/accept?token=${token}&userId=${userId}`;
    const mainContent = `
        <p>Salut ${companyName || email.split('@')[0]},</p>
        <p>Ai primit o invitație de rol <strong>${role}</strong>. Apasă pe link pentru a accepta și a finaliza crearea contului.</p>
        ${generateEmailButton(buttonUrl, "Acceptă invitația")}
    `;
    const footerContent = "Dacă nu ați solicitat această invitație, puteți ignora acest email.";
    const mailOptions = {
        from: emailAddress,
        to: email,
        subject: "Invitație Excerptum",
        html: generateEmailTemplate(companyName || email, mainContent, footerContent)
    };
    return sendAutomaticEmail(mailOptions);
}

export {
    sendResetPasswordEmail,
    verificationLinkEmail,
    activateAccountReminderEmail,
    accountDeletedDueToInactivationEmail,
    sendInvitationEmail

}