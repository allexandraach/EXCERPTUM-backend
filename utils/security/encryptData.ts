import bcrypt from "bcrypt";

async function encryptData(data) {
    const encryptedData = await bcrypt.hash(data, 5);
    return encryptedData;
}

export { encryptData };
